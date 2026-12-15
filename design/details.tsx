import { useState } from "react";
import { date, files, me, money, records, roles, sampleHash, type Agreement } from "./fixtures";
import {
  Amount,
  FileSample,
  Heading,
  History,
  Icon,
  link,
  CopyValue,
  More,
  PanelTitle,
  Participants,
  query,
  Status,
  Transaction,
} from "./common";
const hints: Record<string, string> = {
  Submitted: "Check the work against the terms. Approval lets the provider claim the full deposit.",
  Created:
    "Compare the agreed terms before accepting. The delivery deadline also applies to acceptance and funding.",
  Accepted:
    "Check the remaining delivery time before locking the agreed amount. Funding ends your right to cancel.",
  Funded:
    "Share the file privately and register its digest before the deadline. After that, anyone can request a full refund for the client if delivery is missing.",
  Disputed:
    "Review the evidence from both parties. Award the full deposit to one party. After the deadline, anyone can submit a transaction to split the deposit equally. The provider gets any extra wei.",
};

function Register({ a }: { a: Agreement }) {
  return (
    <section>
      <PanelTitle>Documents</PanelTitle>
      {[a.terms, a.deliverable].map((digest, i) => (
        <div className="document" key={i}>
          {digest ? (
            <>
              <details>
                <summary>
                  <span>{i ? "Deliverable" : "Agreement terms"}</span>
                  <small>SHA-256</small>
                  <Icon name="chevron-down" size={15} />
                </summary>
                <CopyValue value={digest} label={i ? "deliverable digest" : "terms digest"} />
              </details>
              <a
                className="textLink"
                aria-label={i ? "Verify deliverable" : "Verify terms"}
                href={link("verify", a.id, i ? "&file=delivery" : "")}
              >
                Verify
              </a>
            </>
          ) : (
            <>
              <span>Deliverable</span>
              <small>No registered digest</small>
            </>
          )}
        </div>
      ))}
    </section>
  );
}
function Ledger({ a }: { a: Agreement }) {
  return (
    <section className="ledgerBox">
      <PanelTitle>Payment allocation</PanelTitle>
      {!a.locked && (
        <div className="pair">
          <span>Locked in escrow</span>
          <Amount value={a.locked} />
        </div>
      )}
      <table className="distribution" aria-label="Payment allocation in test ETH">
        <thead>
          <tr>
            <th>Recipient</th>
            <th>Claimable</th>
            <th>Withdrawn</th>
          </tr>
        </thead>
        <tbody>
          {a.shares.map((share, i) => (
            <tr key={i}>
              <td>{i ? "Provider" : "Client"}</td>
              <td>{money(share.claim)}</td>
              <td>{money(share.withdrawn)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <details className="funding">
        <summary>
          Payment details <Icon name="chevron-down" size={15} />
        </summary>
        <div className="pair">
          Agreed <Amount value={a.amount} />
        </div>
        <div className="pair">
          Deposited <Amount value={a.deposited} />
        </div>
        <small>Settlement creates a claim. A separate withdrawal transfers the funds.</small>
      </details>
    </section>
  );
}
function Dates({ a }: { a: Agreement }) {
  const dates = [a.delivery, a.review, a.decision];
  if (!a.terminal && a.deadline === a.delivery) return null;
  return (
    <section>
      <PanelTitle>Original deadlines</PanelTitle>
      {dates.map((t, i) =>
        t && (a.terminal || t !== a.deadline) ? (
          <div className="pair" key={i}>
            <span>{["Delivery", "Review", "Decision"][i]}</span>
            <span>{date(t, "full")} UTC</span>
          </div>
        ) : null,
      )}
    </section>
  );
}
function Action({ a }: { a: Agreement }) {
  const [file, setFile] = useState("");
  const accept = a.actions.includes("Accept terms");
  const submit = a.actions.includes("Submit delivery");
  const frozen = (accept && file !== files[0]) || (submit && !file);
  const timeout = a.expired && !!a.locked;
  const note = timeout
    ? (a.decision
        ? "Settlement splits the deposit equally. The provider gets any extra wei. Each party must withdraw separately."
        : a.review
          ? "The provider can claim the entire deposit after settlement."
          : "The client can claim the entire deposit after settlement.") +
      " Any wallet can submit this transaction and pay gas. The caller earns no reward."
    : a.terminal
      ? a.status === "Cancelled"
        ? "Cancelled before funding. No funds were deposited."
        : a.mine
          ? "Withdraw your claim to receive it at the connected address."
          : "This agreement is closed. The payment record shows each withdrawal."
      : a.role === "Observer"
        ? "This wallet has no assigned role."
        : hints[a.status];
  return (
    <section className="decision">
      <h2>{timeout ? "Settlement available" : a.terminal ? a.reason || "Cancelled" : a.task}</h2>
      {!a.terminal && (
        <div className={"cutoff" + (a.expired ? " danger" : "")}>
          {a.decision ? "Decision" : a.review ? "Review" : "Delivery"}{" "}
          {a.expired ? "deadline passed" : "due"} <strong>{date(a.deadline, "full")} UTC</strong>
        </div>
      )}
      {a.mine > 0n && (
        <div className="cutoff">
          Available to withdraw{" "}
          <strong>
            <Amount value={a.mine} />
          </strong>
        </div>
      )}
      <p>
        {note}{" "}
        {a.status === "Submitted" &&
          !a.expired &&
          "Once review expires, anyone can submit a transaction to grant the same claim."}
      </p>
      {(submit || accept) && (
        <>
          <FileSample
            name={accept ? "Local terms file" : "Local deliverable"}
            value={file}
            update={setFile}
          />
          <small role="status">
            {!file
              ? "Sample SHA-256 only. Files stay on your device."
              : frozen
                ? "Digest mismatch. Choose the agreed terms file."
                : accept
                  ? "Sample digest matches."
                  : "Sample digest ready."}
          </small>
        </>
      )}
      {!frozen && (
        <div className="actions">
          {a.actions.map((action) => (
            <Transaction key={action} action={action}>
              <strong>
                #{a.id} {a.title}
              </strong>
              <p>
                {action === "Withdraw"
                  ? "Transfer to your wallet"
                  : action === "Fund escrow"
                    ? "Deposit into escrow"
                    : "Agreed payment"}{" "}
                · {money(action === "Withdraw" ? a.mine : a.amount)} test ETH
              </p>
              <p>
                {action === "Fund escrow"
                  ? a.amount.toString() + " wei plus gas."
                  : "Zero ETH sent with this request. Gas applies."}
              </p>
              {[
                "Approve delivery",
                "Award provider",
                "Award client",
                "Trigger refund",
                "Settle review",
                "Settle split",
              ].includes(action) && (
                <p>
                  {action === "Settle split"
                    ? note
                    : (["Award client", "Trigger refund"].includes(action) ? "Client" : "Provider") +
                      " can claim the entire deposit. No transfer yet."}
                </p>
              )}
              {!a.terminal && (
                <p>
                  {a.expired
                    ? "Eligible from "
                    : action === "Cancel agreement"
                      ? "Delivery deadline "
                      : "Must be included before "}
                  {date(a.deadline, "full")} UTC.
                </p>
              )}
              {action === "Raise dispute" && <p>Opens a 72-hour decision window. The funds stay locked.</p>}
              {action === "Cancel agreement" && <p>This will permanently close the unfunded agreement.</p>}
              {(accept || submit) && (
                <code>{accept ? a.terms : sampleHash(811 + files.indexOf(file))}</code>
              )}
            </Transaction>
          ))}
        </div>
      )}
    </section>
  );
}
export function Detail({ a }: { a: Agreement }) {
  return (
    <article className="detail">
      <div className="crumb">
        <a href={link("agreements")}>Agreements</a> / #{a.id}
      </div>
      <div className="identity">
        <div>
          <h1>{a.title}</h1>
          <p className="myRole">
            <Status status={a.status} /> <span>·</span>{" "}
            {a.role === "Observer" ? "No assigned role" : "You’re the " + a.role.toLowerCase()}
          </p>
        </div>
        <div className="contractAmount">
          {a.locked ? "Locked in escrow" : "Agreed payment"}
          <Amount value={a.locked || a.amount} />
        </div>
      </div>
      <div className="detailGrid">
        <Action a={a} />
        <Ledger a={a} />
        <Register a={a} />
        <Participants a={a} />
        <section className="timeline">
          <PanelTitle>Activity</PanelTitle>
          <History items={[...a.history].reverse()} />
        </section>
        <Dates a={a} />
      </div>
    </article>
  );
}

export function Verify({ a }: { a: Agreement }) {
  const isDelivery = query.get("file") === "delivery" && !!a.deliverable;
  const digest = isDelivery ? a.deliverable : a.terms;
  const [selected, setSelected] = useState("");
  const match = selected === files[Number(isDelivery)];
  const local =
    selected === files[0]
      ? a.terms
      : selected === files[1] && a.deliverable
        ? a.deliverable
        : sampleHash(3124);
  return (
    <div className="narrow">
      <Heading sub="Check a file against the SHA-256 digest recorded for an agreement.">
        Verify document
      </Heading>
      <div className="verifyRow">
        <label>
          Agreement
          <select
            name="agreement"
            value={a.id}
            onChange={(e) => location.assign(link("verify", +e.target.value))}
          >
            {records.map((r) => (
              <option key={r.id} value={r.id}>
                #{r.id} {r.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Document type
          <select
            name="document"
            value={isDelivery ? "delivery" : "terms"}
            onChange={(e) => location.assign(link("verify", a.id, "&file=" + e.target.value))}
          >
            <option value="terms">Agreement terms</option>
            {a.deliverable && <option value="delivery">Deliverable</option>}
          </select>
        </label>
      </div>
      <details className="digest">
        <summary>
          Registered SHA-256 <Icon name="chevron-down" size={15} />
        </summary>
        <CopyValue value={digest} label="registered digest" />
      </details>
      <FileSample name="Local document" value={selected} update={setSelected} />
      <p>Sample files simulate a local comparison. Nothing is uploaded, hashed or signed.</p>
      <div aria-live="polite">
        {selected && (
          <div className="notice">
            <h2 className={match ? "success" : "danger"}>{match ? "Digests match" : "Digest mismatch"}</h2>
            <small>Simulated local SHA-256</small>
            <CopyValue key={local} value={local} label="sample digest" />
            <p>
              {match
                ? "The bytes correspond to the registered digest. This cannot establish authorship, authenticity, quality or legal enforceability."
                : "Check the agreement, file type and version with the other party before proceeding."}
            </p>
          </div>
        )}
      </div>
      <More to={link("details", a.id)}>Return to agreement</More>
    </div>
  );
}

export function Lookup() {
  const [id, setId] = useState(query.get("id") ?? "116");
  const a = records.find((x) => String(x.id) === id);
  return (
    <div className="narrow">
      <Heading sub="Use an ID to inspect a public record. Only sample IDs 114 to 128 are available.">
        Public agreement
      </Heading>
      <label>
        Agreement ID
        <input
          autoComplete="off"
          name="id"
          inputMode="numeric"
          value={id}
          onChange={(e) => setId(e.target.value)}
        />
      </label>
      <div className="notice" aria-live="polite">
        {a ? (
          <>
            <h2>{a.title}</h2>
            <p>
              {a.parties.includes(me)
                ? "Your role is " + roles[a.parties.indexOf(me)] + "."
                : "You have no assigned role. Anyone may trigger an eligible timeout."}
            </p>
            <More to={link("details", a.id)}>Open agreement</More>
          </>
        ) : (
          <span>No sample found. Check the ID.</span>
        )}
      </div>
    </div>
  );
}
