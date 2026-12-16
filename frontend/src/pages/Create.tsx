import { useEffect, useState, type FormEvent } from "react";
import { DocumentPicker } from "../components/DocumentPicker";
import { Heading } from "../components/common";
import { link } from "../hooks/navigation";
import type { Address, DocumentInfo, Simulation, Terms, Workspace, Write } from "../types/accord";
import {
  deadlineUtc,
  parseAmount,
  short,
  validateTerms,
  validAddress,
  validDigest,
  zeroHash,
} from "../utils/agreements";

const blank = { title: "", amount: "", deadline: "", provider: "", arbiter: "" };
type Field = keyof typeof blank;

export function Create({
  workspace,
  simulation,
  review,
}: {
  workspace: Workspace;
  simulation?: Simulation;
  review: (write: Write) => void;
}) {
  const [values, setValues] = useState(blank);
  const [file, setFile] = useState<DocumentInfo>();
  const [checked, setChecked] = useState(false);
  const dirty = !!file || Object.values(values).some(Boolean);
  useEffect(() => {
    if (!dirty) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  function address(value: string): Address {
    const trimmed = value.trim();
    return validAddress(trimmed) ? trimmed : "0x";
  }
  const terms: Terms = {
    title: values.title.trim(),
    provider: address(values.provider),
    arbiter: address(values.arbiter),
    amount: parseAmount(values.amount.trim()),
    deliveryDeadline: deadlineUtc(values.deadline),
    termsHash: file && !file.error && validDigest(file.digest) ? file.digest : zeroHash,
  };
  const errors = validateTerms(terms, workspace.account, workspace.now);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setChecked(true);
    if (Object.keys(errors).length) {
      const key = Object.keys(errors)[0];
      const name =
        key === "deliveryDeadline"
          ? "deadline"
          : key === "termsHash"
            ? simulation && file && !file.sample
              ? "digest"
              : "file"
            : key;
      (e.currentTarget.elements.namedItem(name) as HTMLElement)?.focus();
      return;
    }
    review({ method: "createAgreement", terms });
  }
  function field(name: Field, label: string, placeholder?: string) {
    const issue = checked && errors[name === "deadline" ? "deliveryDeadline" : name];
    const attrs = {
      name,
      autoComplete: "off",
      spellCheck: name === "title",
      placeholder,
      value: values[name],
      "aria-invalid": !!issue,
      "aria-describedby": name + "-issue",
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setValues({ ...values, [name]: e.target.value }),
    };
    return (
      <label>
        {label}
        {name === "provider" || name === "arbiter" ? (
          <textarea {...attrs} rows={1} autoCapitalize="none" />
        ) : (
          <input
            {...attrs}
            type={name === "deadline" ? "datetime-local" : "text"}
            inputMode={name === "amount" ? "decimal" : undefined}
          />
        )}
        <span role="alert" className="error" id={name + "-issue"}>
          {issue}
        </span>
      </label>
    );
  }
  return (
    <div className="narrow">
      <Heading
        sub={"Client wallet " + short(workspace.account) + ". Confirm both participants before you sign."}
        action={
          simulation && !dirty ? (
            <button
              className="text"
              onClick={() => {
                setValues(simulation.draft());
                setFile(simulation.examples()[0]);
              }}
            >
              Fill sample
            </button>
          ) : null
        }
      >
        New agreement
      </Heading>
      <form className="creation" data-dirty={dirty} onSubmit={submit} noValidate>
        {field("title", "Public agreement title", "e.g. Customer reporting portal…")}
        <div className="field-pair">
          {field("amount", "Payment (test ETH)", "e.g. 0.01…")}
          {field("deadline", "Delivery deadline (UTC)")}
        </div>
        {field("provider", "Service provider wallet", "0x…")}
        {field("arbiter", "Arbiter wallet", "0x…")}
        <fieldset>
          <legend>Agreement terms</legend>
          <p>Share the file with the provider separately. Only its SHA-256 digest goes on-chain.</p>
          <DocumentPicker
            simulation={simulation}
            value={file}
            onChange={setFile}
            error={checked ? errors.termsHash : undefined}
          />
        </fieldset>
        <div className="buttons end">
          <small>Creation costs gas only. Fund escrow after acceptance.</small>
          <a className="plain" href={link("agreements")}>
            Cancel
          </a>
          <button className="primary" disabled={file?.busy}>Review agreement</button>
        </div>
      </form>
    </div>
  );
}
