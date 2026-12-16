import { useState } from "react";
import { DocumentPicker } from "../components/DocumentPicker";
import { CopyValue, Heading, Icon } from "../components/common";
import { link, navigate } from "../hooks/navigation";
import type { AgreementRecord, DocumentInfo, Simulation, Workspace } from "../types/accord";
import { same, validDigest } from "../utils/agreements";

export function Verify({
  workspace,
  record,
  delivery,
  simulation,
}: {
  workspace: Workspace;
  record: AgreementRecord;
  delivery: boolean;
  simulation?: Simulation;
}) {
  const [file, selectFile] = useState<DocumentInfo>();
  const stored = delivery ? record.deliverableHash : record.termsHash;
  const registered = validDigest(stored);
  const compared = file && validDigest(file.digest) && !file.error && registered;
  const matches = compared && same(file.digest, stored);
  return (
    <div className="narrow">
      <Heading sub="Compare a document with the SHA-256 digest on an agreement.">Verify document</Heading>
      <div className="field-pair verify-fields">
        <label>
          Agreement
          <select
            name="agreement"
            value={String(record.id)}
            onChange={(e) =>
              navigate(
                link("verify", BigInt(e.target.value), { type: delivery ? "delivery" : "terms" }),
                true,
              )
            }
          >
            {workspace.records.map((a) => (
              <option key={String(a.id)} value={String(a.id)}>
                #{String(a.id)} {a.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Document type
          <select
            name="documentType"
            value={delivery ? "delivery" : "terms"}
            onChange={(e) => navigate(link("verify", record.id, { type: e.target.value }), true)}
          >
            <option value="terms">Agreement terms</option>
            <option value="delivery">Deliverable</option>
          </select>
        </label>
      </div>
      <section className="section">
        <h2>Local document</h2>
        <DocumentPicker
          record={record}
          delivery={delivery}
          value={file}
          onChange={selectFile}
          simulation={simulation}
          preview={false}
        />
      </section>
      <section className="section comparison">
        <h2>Digest comparison</h2>
        <div role="status">
          {compared && (
            <div className={"result " + (matches ? "good" : "error")}>
              <Icon name={matches ? "circle-check" : "alert-circle"} size={20} />
              <div>
                <strong>{matches ? "Digests match" : "Digests differ"}{simulation ? " · Simulation" : ""}</strong>
                <p>
                  {matches
                    ? simulation ? "Both values are identical. No file bytes were verified." : "The selected file has the same SHA-256 digest as the on-chain record."
                    : "Check the document version, agreement and document type with the sender."}
                </p>
              </div>
            </div>
          )}
        </div>
        <strong>Registered digest</strong>
        {registered ? (
          <CopyValue label="registered digest" value={stored} />
        ) : (
          <p role="status">No digest is registered for this document yet.</p>
        )}
        <strong>{simulation ? (file?.sample ? "Computed digest (simulation)" : "Supplied digest") : "Computed SHA-256 digest"}</strong>
        {file && validDigest(file.digest) && !file.error ? (
          <CopyValue label="comparison digest" value={file.digest} />
        ) : (
          <p>
            {file?.error
              ? "Comparison unavailable."
              : file
                ? file.busy ? "Waiting for SHA-256…" : simulation ? "Enter a nonzero 32-byte test digest." : "Comparison unavailable."
                : "Select a document to compare."}
          </p>
        )}
      </section>
      <p className="fine-print">
        A SHA-256 match supports byte correspondence, assuming SHA-256 remains secure. Authorship,
        quality, legal validity, availability and confidentiality require separate checks.
      </p>
      <a className="back" href={link("details", record.id)}>
        <Icon name="arrow-left" />
        Return to agreement
      </a>
    </div>
  );
}
