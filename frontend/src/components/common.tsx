import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { money } from "../utils/agreements";
import type { Status as AgreementStatus } from "../types/accord";

export function Icon({ name, size = 17 }: { name: string; size?: number }) {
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
      <use href={"/icons.svg#" + name} />
    </svg>
  );
}

export function Amount({ value }: { value: bigint }) {
  const formatted = money(value);
  return (
    <span className={"amount" + (formatted.length > 11 ? " precise" : "")} data-zero={value === 0n} translate="no">
      {formatted} <span>ETH</span>
    </span>
  );
}

export function Status({ status }: { status: AgreementStatus }) {
  return (
    <span className={"status " + status}>
      <i aria-hidden="true" />
      {status}
    </span>
  );
}

export function Heading({
  children,
  action,
  sub,
}: {
  children: ReactNode;
  action?: ReactNode;
  sub?: ReactNode;
}) {
  return (
    <div className="heading">
      <div>
        <h1>{children}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function CopyValue({ value, label }: { value: string; label: string }) {
  const [result, setResult] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setResult("Copied");
    } catch {
      setResult("Select the text to copy it manually.");
    }
  }
  return (
    <div className="copy-value">
      <code translate="no">{value}</code>
      <button
        className="text"
        type="button"
        onClick={copy}
        onBlur={() => setResult("")}
        aria-label={"Copy " + label}
      >
        Copy
      </button>
      <small role="status">{result}</small>
    </div>
  );
}

export function Disclosure({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <details>
      <summary>
        {title}
        <Icon name="chevron-down" size={15} />
      </summary>
      {children}
    </details>
  );
}

export function Dialog({
  title,
  children,
  onClose,
  busy = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  function dismiss() {
    const node = ref.current;
    if (!node || busy || node.inert) return;
    node.inert = true;
    node.classList.add("leaving");
    Promise.allSettled(node.getAnimations().map((animation) => animation.finished)).then(() => {
      if (node.isConnected) onClose();
    });
  }
  useLayoutEffect(() => {
    const node = ref.current!;
    const opener = document.activeElement;
    node.showModal();
    return () => {
      node.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
      else document.querySelector("main")?.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
          "button:enabled, input:enabled, select:enabled, summary, a[href]",
        )).filter((element) => element.checkVisibility());
        const first = controls.at(0);
        const last = controls.at(-1);
        if (!first || !last) event.preventDefault();
        else if (event.target === (event.shiftKey ? first : last)) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
        }
      }}
      onCancel={(e) => {
        e.preventDefault();
        dismiss();
      }}
    >
      <div className="dialog-top">
        <h2 id="dialog-title">{title}</h2>
        <button
          type="button"
          disabled={busy}
          className="icon-button"
          aria-label="Close"
          onClick={dismiss}
        >
          <Icon name="x" size={20} />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function Empty({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="empty">
      <Icon name="inbox" size={24} />
      <h2>{title}</h2>
      {children}
    </section>
  );
}
