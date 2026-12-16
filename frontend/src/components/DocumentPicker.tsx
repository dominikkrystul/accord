import { useEffect, useId, useRef, useState } from "react";
import type { AgreementRecord, DocumentInfo, Simulation } from "../types/accord";
import { documentSelection } from "../utils/documents";
import { validDigest } from "../utils/agreements";
import { CopyValue, Disclosure, Icon } from "./common";

interface PickerProps {
  simulation?: Simulation;
  record?: AgreementRecord;
  delivery?: boolean;
  value?: DocumentInfo;
  onChange: (file?: DocumentInfo) => void;
  error?: string;
  preview?: boolean;
}

export function DocumentPicker({
  simulation,
  record,
  delivery = false,
  value,
  onChange,
  error,
  preview = true,
}: PickerProps) {
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const [selection] = useState(documentSelection);
  useEffect(() => () => selection.clear(), [selection]);
  const examples = simulation?.examples(record, delivery);
  const issue = value?.error || (!value?.busy && error);
  const fileAction = value && !simulation ? "Replace file" : "Choose file";
  return (
    <div className={"picker" + (simulation ? " simulated" : "")}>
      <div className="picker-options">
        {!simulation && (
          <div className="file-summary">
            <Icon name={value ? "file-text" : "files"} size={21} />
            <div>
              {value && <strong key={value.name}><bdi>{value.name}</bdi></strong>}
              <small id={id + "-help"}>
                {value ? value.size.toLocaleString("en-GB") + (value.size === 1 ? " byte" : " bytes") : "Up to 16 MiB"}
                {" · "}SHA-256 runs locally. Files stay on this device.
              </small>
            </div>
          </div>
        )}
        <label className="file-button secondary">
          {simulation && <Icon name="file-text" />}
          {fileAction}
          <input
            type="file"
            name="file"
            aria-label={fileAction}
            ref={input}
            aria-invalid={!!issue}
            aria-describedby={id + "-help " + id + "-issue"}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              if (simulation) onChange({ name: file.name, size: file.size, digest: "" });
              else void selection.hash(file, onChange);
            }}
          />
        </label>
        {examples && (
          <>
            <span>or</span>
            <select
              name="example"
              aria-label="Simulation document"
              value={value?.sample ? value.name : ""}
              aria-describedby={id + "-help " + id + "-issue"}
              aria-invalid={!!issue}
              onChange={(e) => {
                if (input.current) input.current.value = "";
                onChange(examples.find((file) => file.name === e.target.value));
              }}
            >
              <option value="">Choose a sample…</option>
              {examples.map((file) => (
                <option key={file.name}>{file.name}</option>
              ))}
            </select>
          </>
        )}
        {value && (
          <button
            type="button"
            aria-label="Remove document"
            className="icon-button"
            onClick={() => {
              if (input.current) input.current.value = "";
              selection.clear();
              onChange(undefined);
              input.current?.focus();
            }}
          >
            <Icon name="x" />
          </button>
        )}
      </div>
      {simulation && (
        <small id={id + "-help"}>
          {value?.sample
            ? "Simulated digest. No file was read or uploaded."
            : "Use a sample or supply a test digest for a local file. No hashing or upload."}
        </small>
      )}
      <div role="status">{value?.busy && <p className="loading">Computing SHA-256…</p>}</div>
      {value && (
        <>
          {simulation && (
            <div className="file-info">
              <span><bdi>{value.name}</bdi> · {value.size.toLocaleString("en-GB")} bytes</span>
            </div>
          )}
          {simulation && !value.sample && (
            <label>
              Test SHA-256 digest
              <input
                name="digest"
                spellCheck={false}
                autoComplete="off"
                value={value.digest}
                placeholder="0x followed by 64 hex digits…"
                aria-describedby={id + "-issue"}
                aria-invalid={!!issue}
                onChange={(e) => onChange({ ...value, digest: e.target.value.trim() })}
              />
            </label>
          )}
          {preview && validDigest(value.digest) && (
            <Disclosure title={value.sample ? "Sample SHA-256 digest" : simulation ? "Supplied SHA-256 digest" : "Computed SHA-256 digest"}>
              <CopyValue label="document digest" value={value.digest} />
            </Disclosure>
          )}
        </>
      )}
      <span id={id + "-issue"} className="error" role="alert">
        {issue}
      </span>
    </div>
  );
}
