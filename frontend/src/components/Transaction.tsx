import { useLayoutEffect, useRef, useState } from "react";
import type { AccordAdapter, Address, AgreementRecord, Transaction, Write } from "../types/accord";
import { actionNames, allocation, claim, cutoff, date, money, roleOf } from "../utils/agreements";
import { link, navigate } from "../hooks/navigation";
import { Amount, CopyValue, Dialog, Disclosure, Icon } from "./common";

const consequence = {
  createAgreement:
    "The title, participants, payment, deadline and digest become public and permanent.",
  acceptAgreement: "You accept the terms identified by this digest. The client may now fund or cancel.",
  cancelAgreement: "Cancellation is permanent. Nothing has been deposited.",
  fundAgreement: "The exact payment enters escrow. You cannot cancel after funding.",
  submitDeliverable:
    "The digest becomes permanent. Submission starts a 48-hour review and ends the delivery refund option.",
  approveDeliverable:
    "Approval closes the agreement. The provider must withdraw the new claim separately.",
  raiseDispute:
    "The payment stays locked. The arbiter has 72 hours to award it. Approval is no longer possible.",
  resolveDispute: "Your award is final. The selected recipient must withdraw the claim separately.",
  claimDeliveryRefund: "The full refund becomes claimable by the client.",
  claimReviewTimeout: "The full payment becomes claimable by the provider.",
  settleExpiredDispute: "The client gets half the locked wei, rounded down. The provider gets the remainder. Each withdraws separately.",
  withdraw: "The entire claim goes to your own wallet. The final agreement status stays unchanged.",
};

interface Props {
  adapter: AccordAdapter;
  account: Address;
  record?: AgreementRecord;
  write: Write;
  close: () => void;
}

function Review({ account, record, write }: Props) {
  const terms = write.method === "createAgreement" ? write.terms : record!;
  const due = record ? cutoff(record) : { name: "Delivery", at: terms.deliveryDeadline };
  const payout = write.method === "createAgreement" ? null : allocation(record!.escrow.locked, write);
  const amount = write.method === "withdraw" ? claim(record!, roleOf(record!, account)) : terms.amount;
  return (
    <>
      <div className="review-head">
        <strong>
          {record ? "#" + record.id + " · " : ""}
          <bdi>{terms.title}</bdi>
        </strong>
        <Amount value={amount} />
        <small>
          {write.method === "withdraw" ? "Your claim" : "Agreed payment"} · {String(amount)} wei
        </small>
      </div>
      {write.method === "createAgreement" && <p><strong>No funds move into escrow. Fund it after acceptance.</strong></p>}
      <p>{consequence[write.method]}</p>
      <dl className="review-data">
        <dt>{write.method === "withdraw" ? "Recipient" : "Your wallet"}</dt>
        <dd>
          <code>{account}</code>
        </dd>
        {due && (
          <>
            <dt>{due.name} deadline</dt>
            <dd>{date(due.at)} UTC</dd>
          </>
        )}
        {write.method === "raiseDispute" && (
          <>
            <dt>Arbiter</dt>
            <dd><code>{terms.arbiter}</code></dd>
          </>
        )}
        {(write.method === "createAgreement" || write.method === "fundAgreement") && (
          <>
            <dt>Provider</dt>
            <dd>
              <code>{terms.provider}</code>
            </dd>
            <dt>Arbiter</dt>
            <dd>
              <code>{terms.arbiter}</code>
            </dd>
          </>
        )}
        {(write.method === "createAgreement" ||
          write.method === "acceptAgreement" ||
          write.method === "submitDeliverable" ||
          write.method === "fundAgreement") && (
          <>
            <dt>{write.method === "submitDeliverable" ? "Delivery digest" : "Terms digest"}</dt>
            <dd>
              <code>
                {write.method === "submitDeliverable" ? write.deliverableHash : terms.termsHash}
              </code>
            </dd>
          </>
        )}
        {payout &&
          (["client", "provider"] as const).map((role) => {
            const share = role === "client" ? payout.clientAmount : payout.providerAmount;
            return (
              <div key={role}>
                <dt>{role === "client" ? "Client" : "Provider"} claim</dt>
                <dd>
                  <strong>{money(share)} ETH</strong>
                  {write.method === "settleExpiredDispute" && <small> ({String(share)} wei)</small>}
                  <code>{record![role]}</code>
                </dd>
              </div>
            );
          })}
      </dl>
      {record &&
        due &&
        ["claimDeliveryRefund", "claimReviewTimeout", "settleExpiredDispute"].includes(write.method) && (
          <p>Anyone can trigger this allocation. The caller pays gas on-chain and earns no reward.</p>
        )}
    </>
  );
}

const messages = {
  checking: ["Checking transaction…", "Checking the wallet, agreement and gas estimate before requesting approval."],
  approval: ["Awaiting MetaMask approval…", "Review the request in MetaMask. Blockchain confirmation follows approval."],
  pending: ["Transaction submitted", "Waiting for Ganache to confirm the transaction…"],
  unknown: ["Transaction outcome unknown", "Accord has no matching receipt yet."],
  confirmed: ["Transaction confirmed", "Ganache confirmed the agreement change."],
  rejected: ["Request rejected", "Nothing was sent. You can review the action again."],
  reverted: [
    "Transaction reverted",
    "The contract declined this change. Check the status and deadline. Existing claims are preserved.",
  ],
  failed: [
    "Transaction failed",
    "No confirmation was received. Check the connection and agreement before retrying.",
  ],
};

function confirmation(write: Write, createdId?: bigint) {
  switch (write.method) {
    case "createAgreement":
      return createdId ? "Agreement #" + createdId + " was created. No escrow has been deposited." : undefined;
    case "acceptAgreement": return "Terms accepted. The client can now fund escrow or cancel.";
    case "fundAgreement": return money(write.value) + " ETH is now locked in escrow.";
    case "submitDeliverable": return "Delivery registered. The 48-hour review period has started.";
    case "raiseDispute": return "Dispute opened. Escrow remains locked during the 72-hour decision period.";
    case "cancelAgreement": return "Agreement cancelled before funding.";
    case "withdraw": return "Funds withdrawn to your wallet. The agreement status is unchanged.";
    case "settleExpiredDispute": return "Escrow split. Each recipient can withdraw their allocated share.";
    case "resolveDispute":
      return write.outcome === 0
        ? "Refund available for the client to withdraw."
        : "Payment available for the provider to withdraw.";
    case "claimDeliveryRefund": return "Refund available for the client to withdraw.";
    case "claimReviewTimeout":
    case "approveDeliverable": return "Payment available for the provider to withdraw.";
  }
}

export function TransactionDialog(props: Props & { walletPending: boolean }) {
  const { adapter, account, write, close } = props;
  const sim = adapter.simulation;
  const [tx, setTx] = useState<Transaction>();
  const [outcome, setOutcome] = useState<"confirmed" | "rejected" | "reverted" | "failed">("confirmed");
  const submitted = useRef(false);
  const feedback = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    feedback.current?.focus();
  }, [tx?.state]);
  const title =
    write.method === "createAgreement"
      ? "Review agreement"
      : write.method === "resolveDispute"
        ? write.outcome === 0
          ? "Award client"
          : "Award provider"
        : actionNames[write.method];
  async function send() {
    if (submitted.current) return;
    submitted.current = true;
    setTx({ state: "pending" });
    if (sim) sim.outcome = outcome;
    try {
      setTx(await adapter.send(account, write, (hash) => setTx({ state: "pending", hash })));
    } catch (error) {
      console.error("Accord transaction failed", error);
      setTx({ state: "failed" });
    }
  }
  const created = tx?.state === "confirmed" && write.method === "createAgreement"
    ? tx.receipt.events.find((e) => e.name === "AgreementCreated") : undefined;
  const stage = tx?.state === "pending" && !tx.hash && !sim
    ? props.walletPending ? "approval" : "checking"
    : tx?.state;
  const detail = tx?.state === "confirmed"
    ? confirmation(write, created?.id)
    : tx && "detail" in tx ? tx.detail : undefined;
  function finish() {
    close();
    if (created) navigate(link("details", created.id));
  }
  return (
    <Dialog title={title} onClose={finish} busy={tx?.state === "pending"}>
      {sim && <div className="simulation-note">Simulation · No signing, gas or real transfers</div>}
      <div role="status" aria-atomic="true">
        {tx && stage && (
          <div className="feedback" data-state={stage}>
            <h3 ref={feedback} tabIndex={-1} className={tx.state === "confirmed" ? "good" : tx.state === "pending" ? "" : "error"}>
              <Icon
                name={
                  tx.state === "confirmed"
                    ? "circle-check"
                    : tx.state === "pending"
                      ? "clock"
                      : "alert-circle"
                }
                size={20}
              />
              {messages[stage][0]}
            </h3>
            <p>{detail || messages[stage][1]}</p>
            {tx.state === "unknown" && <p>Check MetaMask Activity before retrying. A matching receipt is required.</p>}
            {tx.state === "pending" && <progress key={stage} aria-label={messages[stage][0]} />}
            {tx.state === "confirmed" ? (
              <Disclosure title="Transaction hash">
                <CopyValue value={tx.receipt.hash} label="transaction hash" />
              </Disclosure>
            ) : tx.hash ? (
              <CopyValue value={tx.hash} label="transaction hash" />
            ) : null}
          </div>
        )}
      </div>
      {!tx && (
        <>
          <Review {...props} />
          {!sim && <p className="fine-print">Review the gas fee in test ETH and sign in MetaMask.</p>}
          {sim && (
            <label className="outcome">
              Simulation outcome
              <select
                name="response"
                value={outcome}
                onChange={(e) => setOutcome(e.target.value as typeof outcome)}
              >
                <option value="confirmed">Confirm transaction</option>
                <option value="rejected">User rejection</option>
                <option value="reverted">Contract revert</option>
                <option value="failed">Network failure</option>
              </select>
            </label>
          )}
          <div className="buttons end">
            <button className="secondary" onClick={close}>
              Go back
            </button>
            <button className="primary" onClick={send}>
              {sim ? "Confirm simulation" : "Confirm transaction"}
            </button>
          </div>
        </>
      )}
      {tx && tx.state !== "pending" && (
        <div className="buttons end">
          <button className="primary" onClick={finish}>
            {created ? "Open agreement" : "Done"}
          </button>
        </div>
      )}
    </Dialog>
  );
}
