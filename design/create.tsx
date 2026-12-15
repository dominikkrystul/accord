import { useEffect, useState } from "react";
import { files, me, now, sampleHash, wallets } from "./fixtures";
import { FileSample, Heading, link, Transaction } from "./common";

const initial = {
  title: "Customer reporting portal",
  provider: wallets[3],
  arbiter: wallets[2],
  amount: "2.75",
  deadline: "2027-01-12T16:00",
  file: files[0],
};
type Field = keyof typeof initial;
const address = /^0x[0-9a-f]{40}$/i;
const max = 2n ** 256n - 1n;
export function Create() {
  const [values, setValues] = useState(initial);
  const [review, setReview] = useState(false);
  const [checked, check] = useState(false);
  const { title, provider, arbiter, amount, deadline, file } = values;
  const dirty = (Object.keys(initial) as Field[]).some((key) => values[key] !== initial[key]);
  useEffect(() => {
    if (!dirty) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  function showReview(enabled: boolean) {
    setReview(enabled);
    window.scrollTo(0, 0);
    document.querySelector("main")?.focus({ preventScroll: true });
  }
  const issues: Partial<Record<Field, string>> = {};
  const parties = [me, provider, arbiter].map((s) => s.toLowerCase());
  for (const key of ["provider", "arbiter"] as const) {
    if (!address.test(values[key]) || /^0x0{40}$/.test(values[key]))
      issues[key] = "Use a nonzero 20-byte wallet address.";
    else if (parties.filter((p) => p === values[key].toLowerCase()).length > 1)
      issues[key] = "Each participant needs a different wallet.";
  }
  const wei = /^\d{1,78}(\.\d{1,18})?$/.test(amount)
    ? BigInt(amount.split(".")[0] + (amount.split(".")[1] || "").padEnd(18, "0"))
    : 0n;
  if (!wei || wei > max)
    issues.amount = "Enter a positive test ETH amount with at most 18 decimal places within the wei limit.";
  if (!title.trim()) issues.title = "Enter a public agreement title.";
  if (!(Date.parse(deadline + "Z") > now)) issues.deadline = "Choose a date after 15 Dec 2026, 11:00 UTC.";
  if (!file) issues.file = "Choose sample terms.";
  function update(field: Field, value: string) {
    setValues({ ...values, [field]: value });
  }
  function field(key: Field, label: string) {
    const error = checked && issues[key];
    if (key === "provider" || key === "arbiter")
      return (
        <label>
          {label}
          <textarea
            autoComplete="off"
            spellCheck={false}
            name={key}
            maxLength={100}
            rows={1}
            aria-invalid={!!error}
            aria-describedby={error ? key + "-error" : undefined}
            value={values[key]}
            onChange={(e) => update(key, e.target.value)}
          />
          {error && (
            <small role="alert" className="danger" id={key + "-error"}>
              {error}
            </small>
          )}
        </label>
      );
    return (
      <label>
        {label}
        <input
          autoComplete="off"
          spellCheck={key === "title"}
          name={key}
          maxLength={key === "title" ? 120 : 100}
          type={key === "deadline" ? "datetime-local" : "text"}
          inputMode={key === "amount" ? "decimal" : undefined}
          aria-invalid={!!error}
          aria-describedby={error ? key + "-error" : undefined}
          value={values[key]}
          onChange={(e) => update(key, e.target.value)}
        />
        {error && (
          <small role="alert" className="danger" id={key + "-error"}>
            {error}
          </small>
        )}
      </label>
    );
  }
  const digest = sampleHash(901 + files.indexOf(file));
  const summary = (
    <div className="summary">
      <strong>{title}</strong>
      <small>Agreed payment</small>
      <strong className="total">{amount} ETH</strong>
      <code>{wei.toString()} wei</code>
      <small>Delivery deadline</small>
      {deadline.replace("T", " ")} UTC
      <small>Client · You</small>
      <code>{me}</code>
      <small>Service provider</small>
      <code>{provider}</code>
      <small>Arbiter</small>
      <code>{arbiter}</code>
      <small>Sample SHA-256 · {file}</small>
      <code>{digest}</code>
    </div>
  );
  return (
    <div className="narrow creation">
      <Heading
        sub={
          review
            ? "Check the public details. They cannot be edited after creation."
            : "You’re the client. Agree on the provider and arbiter first."
        }
      >
        {review ? "Review agreement" : "New agreement"}
      </Heading>
      {review ? (
        <div>
          {summary}
          <p>
            Creation costs gas only. You fund escrow after acceptance. The contract makes the final checks.
          </p>
          <div className="actions">
            <button type="button" className="button secondary" onClick={() => showReview(false)}>
              Edit details
            </button>
            <Transaction action="Preview confirmation">
              <strong>{title}</strong>
              <p>Agreed amount · {amount} test ETH</p>
              <p>Zero ETH sent. Gas applies. You can fund escrow only after acceptance.</p>
            </Transaction>
          </div>
        </div>
      ) : (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const first = (["title", "amount", "deadline", "provider", "arbiter", "file"] as const).find(
              (key) => issues[key],
            );
            if (first) {
              check(true);
              (
                e.currentTarget.elements.namedItem(first === "file" ? "sample" : first) as HTMLElement
              ).focus();
              return;
            }
            check(false);
            showReview(true);
          }}
        >
          {field("title", "Public agreement title")}
          <div className="formRow">
            {field("amount", "Amount (test ETH)")}
            {field("deadline", "Delivery deadline (UTC)")}
          </div>
          {field("provider", "Provider wallet")}
          {field("arbiter", "Arbiter wallet")}
          <div>
            <FileSample
              name="Terms document (sample)"
              value={file}
              update={(v) => update("file", v)}
              error={checked ? issues.file : undefined}
            />
            <small>Files stay local. Only the SHA-256 digest is registered.</small>
          </div>
          <div className="actions">
            <a href={link("agreements")}>Cancel</a>
            <button type="submit" className="button">
              Review agreement
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
