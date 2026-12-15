import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { me, short, money, sampleHash, roles, files, date, activity, type Agreement } from "./fixtures";
import icons from "./assets/icons.svg?url";

export const query = new URLSearchParams(location.search);
export const view = query.get("view") || "overview";
export const link = (page: string, id?: number, extra = "") =>
  "?view=" + page + (id ? "&id=" + id : "") + extra;
export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <use href={icons + "#" + name} />
    </svg>
  );
}
export function Amount({ value }: { value: bigint }) {
  return (
    <span className="amount">
      {money(value)} <span>ETH</span>
    </span>
  );
}
export function Status({ status }: { status: string }) {
  return <span className={"status " + status}>{status}</span>;
}
export function Heading({
  children,
  sub,
  action,
}: {
  children: ReactNode;
  sub?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <header className="heading">
      <div>
        <h1>{children}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {action}
    </header>
  );
}
export function PanelTitle({ children }: { children: ReactNode }) {
  return <h2 className="panelTitle">{children}</h2>;
}
export function More({ to, children }: { to: string; children: ReactNode }) {
  return (
    <a className="textLink" href={to}>
      {children}
    </a>
  );
}
export function CopyValue({ value, label }: { value: string; label: string }) {
  const [result, setResult] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setResult("Copied");
    } catch {
      setResult("Select and copy the text manually.");
    }
  }
  return (
    <div className="copyValue">
      <code translate="no">{value}</code>
      <button
        type="button"
        className="textLink"
        onClick={copy}
        aria-label={"Copy " + label}
        onBlur={() => setResult("")}
      >
        {result === "Copied" ? result : "Copy"}
      </button>
      <span role="status" className={result === "Copied" ? "sr" : "danger"}>
        {result}
      </span>
    </div>
  );
}

export function History({ items }: { items?: typeof activity }) {
  return (
    <ol className="history" aria-label="Confirmed transactions">
      {(items ?? activity).map((x) => (
        <li key={x.tx}>
          <details>
            <summary>
              <span>{x.event}</span>
              <time dateTime={new Date(x.when).toISOString()}>
                {date(x.when)}, {date(x.when, "time")} UTC
              </time>
              <Icon name="chevron-down" size={15} />
            </summary>
            <div className="metadata">
              <small>Confirmed {date(x.when, "full")} UTC · Transaction hash</small>
              <CopyValue value={x.tx} label="transaction hash" />
              <small>Sender</small>
              <CopyValue value={x.actor} label="sender address" />
            </div>
          </details>
          {!items && (
            <a href={link("details", x.id)}>
              #{x.id} {x.title}
            </a>
          )}
        </li>
      ))}
    </ol>
  );
}
export function Participants({ a }: { a: Agreement }) {
  return (
    <section className="participants">
      <PanelTitle>Participants</PanelTitle>
      {a.parties.map((address, i) => (
        <details key={address}>
          <summary>
            <span>
              {roles[i]} {address === me && <b>(you)</b>}
            </span>
            <code>{short(address)}</code>
            <Icon name="chevron-down" size={15} />
          </summary>
          <CopyValue value={address} label={roles[i] + " address"} />
        </details>
      ))}
    </section>
  );
}
export function FileSample({
  name,
  value,
  update,
  error,
}: {
  error?: string;
  name: string;
  value: string;
  update: (file: string) => void;
}) {
  return (
    <label>
      {name}
      <span className="file">
        <Icon name="file-description" size={18} />
        <select
          aria-invalid={!!error}
          aria-describedby={error ? "file-error" : undefined}
          name="sample"
          value={value}
          onChange={(e) => update(e.target.value)}
        >
          <option value="">Choose a sample file…</option>
          {files.map((file) => (
            <option key={file}>{file}</option>
          ))}
        </select>
      </span>
      {error && (
        <small role="alert" className="danger" id="file-error">
          {error}
        </small>
      )}
    </label>
  );
}
const outcomes = {
  "Awaiting wallet":
    "In the application, check the request in MetaMask. No funds move while you review it.",
  Pending:
    "Waiting for a receipt. The agreement has not been refreshed. Keep the transaction hash. Do not submit again.",
  Rejected:
    "You declined the wallet request. Nothing was submitted. Review the details before trying again.",
  Failed:
    "The transaction reverted. The agreement is unchanged. Gas may have been spent. Refresh the agreement before retrying.",
  Confirmed:
    "The receipt succeeded. Refresh the agreement and balances. Only a confirmed withdrawal transfers a claim to the recipient.",
};
export function Transaction({ action, children }: { action: string; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [status, setStatus] = useState<keyof typeof outcomes>("Awaiting wallet");
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);
  return (
    <>
      <button
        ref={opener}
        className={"button " + (/Cancel|Raise dispute|Award/.test(action) ? "secondary" : "")}
        type="button"
        onClick={() => setOpen(true)}
      >
        {action}
      </button>
      {open && (
        <dialog
          ref={dialog}
          aria-label={action}
          onClose={() => {
            setOpen(false);
            setStatus("Awaiting wallet");
            opener.current?.focus();
          }}
        >
          <div className="line">
            <h2>{action}</h2>
            <button
              type="button"
              className="close"
              aria-label="Close preview"
              onClick={() => dialog.current?.close()}
            >
              <Icon name="x" />
            </button>
          </div>
          <p>Preview only. Nothing will be signed or sent. The contract enforces the rules.</p>
          <div className="summary">
            {children}
            <small>Account · Local network 1337</small>
            <code>{me}</code>
          </div>
          <label>
            Preview transaction state
            <select
              value={status}
              name="outcome"
              onChange={(e) => setStatus(e.target.value as keyof typeof outcomes)}
            >
              {Object.keys(outcomes).map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <div role="status" className="outcome">
            <strong className="sr">{status}</strong>
            <p>{outcomes[status]}</p>
            {!["Rejected", "Awaiting wallet"].includes(status) && (
              <CopyValue value={sampleHash(9130)} label="transaction hash" />
            )}
          </div>
        </dialog>
      )}
    </>
  );
}
