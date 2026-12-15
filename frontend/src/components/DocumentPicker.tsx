import { useRef } from "react";
import type { AgreementRecord, DocumentInfo, Simulation } from "../types/accord";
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
  const examples = simulation?.examples(record, delivery);
  const issue = value?.error || error;
  return (
    <div className="picker">
      <div className="picker-options">
        <label className="file-button secondary">
          <Icon name="file-text" />
          Choose file
          <input
            type="file"
            name="file"
            aria-label="Choose local file"
            ref={input}
            aria-invalid={!!issue}
            aria-describedby="document-help document-issue"
            onChange={(e) => {
              const file = e.target.files?.[0];
              onChange(file ? { name: file.name, size: file.size, digest: "" } : undefined);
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
              aria-describedby="document-help document-issue"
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
      </div>
      <small id="document-help">
        {value?.sample
          ? "Simulated digest. No file was read or uploaded."
          : "Use a sample or supply a test digest for a local file. No hashing or upload."}
      </small>
      {value && (
        <>
          <div className="file-info">
            <span>
              <bdi>{value.name}</bdi> · {value.size.toLocaleString("en-GB")} bytes
            </span>
            <button
              type="button"
              aria-label="Remove document"
              className="icon-button"
              onClick={() => {
                if (input.current) input.current.value = "";
                onChange(undefined);
                input.current?.focus();
              }}
            >
              <Icon name="x" />
            </button>
          </div>
          {!value.sample && (
            <label>
              Test SHA-256 digest
              <input
                name="digest"
                spellCheck={false}
                autoComplete="off"
                value={value.digest}
                placeholder="0x followed by 64 hex digits…"
                aria-describedby="document-issue"
                aria-invalid={!!issue}
                onChange={(e) => onChange({ ...value, digest: e.target.value.trim() })}
              />
            </label>
          )}
          {preview && validDigest(value.digest) && (
            <Disclosure title={value.sample ? "Sample SHA-256 digest" : "Supplied SHA-256 digest"}>
              <CopyValue label="document digest" value={value.digest} />
            </Disclosure>
          )}
        </>
      )}
      <span id="document-issue" className="error" role="alert">
        {issue}
      </span>
    </div>
  );
}
