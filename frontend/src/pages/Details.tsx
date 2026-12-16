import { useState } from "react";
import { Activity } from "../components/Activity";
import { Amount, CopyValue, Disclosure, Icon, Status } from "../components/common";
import { DocumentPicker } from "../components/DocumentPicker";
import { link } from "../hooks/navigation";
import {
  roles,
  type Action,
  type AgreementRecord,
  type DocumentInfo,
  type Role,
  type Simulation,
  type Workspace,
  type Write,
} from "../types/accord";
import {
  actionNames,
  claim,
  cutoff,
  date,
  eligible,
  milestone,
  money,
  roleNames,
  roleOf,
  same,
  settlementReason,
  short,
  validDigest,
} from "../utils/agreements";

function Lifecycle({ a }: { a: AgreementRecord }) {
  const steps = a.history
    .flatMap((tx) => tx.events.filter((e) => e.id === a.id).map(milestone))
    .filter(Boolean);
  if (!steps.length) return null;
  return (
    <ol className="lifecycle" aria-label="Recorded agreement lifecycle">
      {steps.map((step, i) => (
        <li key={step} aria-current={i === steps.length - 1 && step === a.status ? "step" : undefined}>
          {i > 0 && <Icon name="chevron-right" size={14} />}
          <span>{step}</span>
        </li>
      ))}
    </ol>
  );
}

function Documents({ a }: { a: AgreementRecord }) {
  return (
    <section className="documents">
      <h2>Documents</h2>
      {[a.termsHash, a.deliverableHash].map((digest, i) => {
        const title = i ? "Deliverable" : "Agreement terms";
        return (
          <div className="document" key={title}>
            {validDigest(digest) ? (
              <>
                <Disclosure
                  title={
                    <>
                      <Icon name="file-text" />
                      <span>{title}</span>
                      <small>SHA-256</small>
                    </>
                  }
                >
                  <CopyValue value={digest} label={title + " digest"} />
                </Disclosure>
                <a
                  href={link("verify", a.id, { type: i ? "delivery" : "terms" })}
                  aria-label={"Verify " + title.toLowerCase()}
                >
                  Verify
                </a>
              </>
            ) : (
              <>
                <span>{title}</span>
                <small>Not registered</small>
              </>
            )}
          </div>
        );
      })}
    </section>
  );
}

function Payment({ a }: { a: AgreementRecord }) {
  return (
    <section className="payment">
      <h2>
        Payment allocation <small>Test ETH</small>
      </h2>
      <table aria-label="Payment allocation in test ETH">
        <thead>
          <tr>
            <th>Recipient</th>
            <th aria-label="Available to withdraw">Available</th>
            <th>Withdrawn</th>
          </tr>
        </thead>
        <tbody>
          {(["client", "provider"] as const).map((r) => (
            <tr key={r}>
              <th scope="row">{r === "client" ? "Client" : "Provider"}</th>
              <td className={a.balances[r].claimable ? "good" : ""} translate="no">
                {money(a.balances[r].claimable)}
              </td>
              <td translate="no">{money(a.balances[r].withdrawn)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Disclosure title="Payment details in wei">
        <dl>
          <dt>Agreed payment</dt>
          <dd>{String(a.amount)} wei</dd>
          <dt>Deposited</dt>
          <dd>{String(a.escrow.deposited)} wei</dd>
          <dt>Locked</dt>
          <dd>{String(a.escrow.locked)} wei</dd>
        </dl>
      </Disclosure>
    </section>
  );
}

function Participants({ a, role }: { a: AgreementRecord; role: Role }) {
  return (
    <section className="participants">
      <h2>Participants</h2>
      {roles.map((r) => (
        <Disclosure
          key={r}
          title={
            <>
              <span>
                {roleNames[r]}
                {r === role ? " (you)" : ""}
              </span>
              <small translate="no">{short(a[r])}</small>
            </>
          }
        >
          <CopyValue label={r + " address"} value={a[r]} />
        </Disclosure>
      ))}
    </section>
  );
}

function decision(a: AgreementRecord, role: Role, now: bigint): [string, string] {
  const expired = (cutoff(a)?.at ?? 0n) <= now;
  const mine = claim(a, role);
  const settled = a.history.find((tx) =>
    tx.events.some((e) => e.id === a.id && e.name === "AgreementSettled"),
  );
  const reason = settled ? settlementReason(settled, a.id) : "Settlement";
  if (mine)
    return [
      "Available to withdraw",
      reason + ". Withdraw " + money(mine) + " ETH to your wallet to collect your share.",
    ];
  switch (a.status) {
    case "Created":
    case "Accepted":
      if (expired)
        return ["Delivery window closed", "The client can still cancel this unfunded agreement."];
      if (a.status === "Created")
        return [
          role === "provider" ? "Accept terms" : "Awaiting acceptance",
          role === "provider"
            ? "Choose the terms file you received from the client. Acceptance and funding must both happen before delivery is due."
            : "The provider must accept the registered terms before the client can fund escrow.",
        ];
      return [
        role === "client" ? "Fund escrow" : "Awaiting funding",
        "Only the client can fund escrow. Check the time left for delivery. Once funded, the agreement cannot be cancelled.",
      ];
    case "Funded":
      if (expired)
        return [
          "Delivery overdue",
          "Anyone can submit a transaction to allocate the full refund to the client. The client then withdraws it.",
        ];
      return [
        role === "provider" ? "Submit deliverable" : "Awaiting delivery",
        role === "provider"
          ? "Share the file with the client separately. Only its SHA-256 digest goes on-chain. Submission starts a 48-hour review."
          : "The provider sends the file outside Accord. Registering its digest starts a 48-hour review.",
      ];
    case "Submitted":
      if (expired)
        return [
          "Review expired",
          "Anyone can submit a transaction to allocate the full payment to the provider. The provider then withdraws it.",
        ];
      return [
        role === "client" ? "Review delivery" : "Awaiting client review",
        role === "client"
          ? "Check the file and review the work. Approval makes the full payment available for the provider to withdraw. After the deadline, anyone can trigger this allocation."
          : "The client can approve or dispute the work. After the deadline, anyone can trigger allocation to the provider.",
      ];
    case "Disputed":
      if (expired)
        return [
          "Decision overdue",
          "Anyone can submit the split transaction. The client gets half the locked wei, rounded down. The provider gets the remainder. Each withdraws separately.",
        ];
      return [
        role === "arbiter" ? "Resolve dispute" : "Awaiting arbitration",
        "Escrow stays locked until settlement. The designated arbiter can award it to either party but cannot withdraw it. After the deadline, anyone can trigger a split. The provider gets any odd wei.",
      ];
    case "Cancelled":
      return ["Agreement cancelled", "The client cancelled before funding. No payment was deposited."];
    default: {
      const outstanding = a.balances.client.claimable + a.balances.provider.claimable;
      return [
        reason,
        outstanding
          ? money(outstanding) + " ETH remains available to withdraw. Each recipient collects their own share."
          : "All allocated funds have been withdrawn. No claims remain.",
      ];
    }
  }
}

interface DetailProps {
  workspace: Workspace;
  record: AgreementRecord;
  simulation?: Simulation;
  review: (write: Write) => void;
}

function Decision({ workspace, record: a, simulation, review }: DetailProps) {
  const [file, setFile] = useState<DocumentInfo>();
  const [checked, check] = useState(false);
  const role = roleOf(a, workspace.account);
  const actions = eligible(a, role, workspace.now);
  const due = cutoff(a);
  const [title, copy] = decision(a, role, workspace.now);
  const { id } = a;
  const accept = actions.includes("acceptAgreement");
  const needsFile = accept || actions.includes("submitDeliverable");
  const digest = file?.digest ?? "";
  const issue = !validDigest(digest)
    ? "Choose a file with a valid SHA-256 digest."
    : accept && !same(digest, a.termsHash)
      ? "This digest differs from the agreed terms. Check the document version."
      : "";
  function request(method: Action["method"]) {
    switch (method) {
      case "fundAgreement":
        return review({ method, id, value: a.amount });
      case "acceptAgreement":
      case "submitDeliverable":
        if (issue || !validDigest(digest)) {
          check(true);
          document.querySelector<HTMLInputElement>(".picker input")?.focus();
          return;
        }
        return review(
          method === "acceptAgreement"
            ? { id, method, expectedTermsHash: digest }
            : { id, method, deliverableHash: digest },
        );
      case "resolveDispute":
        return;
      default:
        return review({ method, id });
    }
  }
  return (
    <section className="decision">
      <h2>{title}</h2>
      {due && (
        <div className={"due" + (workspace.now >= due.at ? " expired" : "")}>
          <Icon name="clock" />
          {due.name} {workspace.now >= due.at ? "expired" : "due"} <strong>{date(due.at)} UTC</strong>
        </div>
      )}
      <p>{copy}</p>
      {role === "observer" && (
        <p>You’re viewing a public agreement. Only eligible timeouts are open to other wallets.</p>
      )}
      {needsFile && (
        <DocumentPicker
          simulation={simulation}
          record={a}
          delivery={!accept}
          value={file}
          onChange={setFile}
          error={checked || (file && !file.busy) ? issue : undefined}
        />
      )}
      {accept && !simulation && !issue && (
        <p className="good terms-match" role="status"><Icon name="circle-check" />The local file matches the registered terms digest.</p>
      )}
      {!!actions.length && (
        <div className="buttons">
          {actions.includes("resolveDispute") ? (
            <>
              <button
                className="secondary"
                onClick={() => review({ method: "resolveDispute", id, outcome: 0 })}
              >
                Award client
              </button>
              <button
                className="secondary"
                onClick={() => review({ method: "resolveDispute", id, outcome: 1 })}
              >
                Award provider
              </button>
            </>
          ) : (
            actions.map((method, i) => (
              <button
                key={method}
                className={i === 0 && method !== "cancelAgreement" ? "primary" : "secondary"}
                disabled={file?.busy && (method === "acceptAgreement" || method === "submitDeliverable")}
                onClick={() => request(method)}
              >
                {actionNames[method]}
              </button>
            ))
          )}
        </div>
      )}
    </section>
  );
}

export function Details(props: DetailProps) {
  const { record: a, workspace } = props;
  const role = roleOf(a, workspace.account);
  return (
    <>
      <nav aria-label="Breadcrumb" className="crumb">
        <a href={link("agreements")}>Agreements</a>
        <Icon name="chevron-right" size={14} />#{String(a.id)}
      </nav>
      <div className="detail-head">
        <div>
          <h1>
            <bdi>{a.title}</bdi>
          </h1>
          <div className="meta" role="status">
            <Status status={a.status} />
            <span>{role === "observer" ? "Public record" : roleNames[role] + " (you)"}</span>
          </div>
        </div>
        <div className="locked">
          <span>Locked in escrow</span>
          <Amount value={a.escrow.locked} />
        </div>
      </div>
      <div className="progress">
        <Lifecycle a={a} />
        <div>
          Agreed payment <Amount value={a.amount} />
        </div>
      </div>
      <div className="detail-grid">
        <Decision key={a.status} {...props} />
        <Payment a={a} />
        <Documents a={a} />
        <Participants a={a} role={role} />
        <section className="timeline">
          <h2>Activity</h2>
          <Activity records={[a]} issue={workspace.activityIssue} />
        </section>
        <section className="conditions">
          <h2>Agreement details</h2>
          <dl>
            {(
              [
                ["Delivery", a.deliveryDeadline],
                ["Review", a.reviewDeadline],
                ["Decision", a.disputeDeadline],
              ] as const
            )
              .filter(([, time]) => time > 0n)
              .map(([label, time]) => (
                <div key={label}>
                  <dt>{label} deadline</dt>
                  <dd>{date(time)} UTC</dd>
                </div>
              ))}
          </dl>
          <p>Deadlines change who can act. Settlement always requires a transaction.</p>
        </section>
      </div>
    </>
  );
}
