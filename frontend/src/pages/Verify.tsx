import { useState } from "react";
import { DocumentPicker } from "../components/DocumentPicker";
import { CopyValue, Disclosure, Heading, Icon } from "../components/common";
import { link, navigate } from "../hooks/navigation";
import type { AgreementRecord, DocumentInfo, Simulation, Workspace } from "../types/accord";
import { same, validDigest } from "../utils/agreements";

interface Verification {
  record: AgreementRecord;
  delivery: boolean;
  simulation?: Simulation;
}

function Comparison({ record, delivery, simulation }: Verification) {
  const [file, selectFile] = useState<DocumentInfo>();
  const stored = delivery ? record.deliverableHash : record.termsHash;
  const computed = file && !file.error && !file.busy && validDigest(file.digest) ? file.digest : undefined;
  const matches = computed && same(computed, stored);
  if (!validDigest(stored)) {
    return (
      <p className="result" role="status">
        <Icon name="clock" size={20} />
        {delivery
          ? "No deliverable registered yet. Check the terms or return after the provider registers the delivery."
          : "This agreement has no registered terms digest."}
      </p>
    );
  }
  return (
    <>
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
      <div role="status" aria-atomic="true">
        {computed && (
          <div key={computed} className={"result " + (matches ? "good" : "error")}>
            <Icon name={matches ? "circle-check" : "alert-circle"} size={24} />
            <div>
              <strong>
                {simulation
                  ? matches ? "Digests match · Simulation" : "Digests differ · Simulation"
                  : matches ? "Document matches" : "Document does not match"}
              </strong>
              <p>
                {simulation
                  ? "Only the supplied digests were compared. No file bytes were read."
                  : matches
                    ? "The file has the same SHA-256 digest as the registered " + (delivery ? "deliverable." : "terms.")
                    : "The file contents differ. Check the agreement, document type and version with the sender."}
              </p>
            </div>
          </div>
        )}
      </div>
      <div className="comparison">
        <Disclosure title={computed ? "Compare SHA-256 digests" : "Registered SHA-256 digest"}>
          <strong>Registered digest</strong>
          <CopyValue label="registered digest" value={stored} />
          {computed && (
            <>
              <strong>{simulation ? "Supplied digest" : "Local file digest"}</strong>
              <CopyValue label="comparison digest" value={computed} />
            </>
          )}
        </Disclosure>
        {!simulation && (
          <p className="fine-print">
            A match checks file contents only. It cannot establish authorship, quality or legal validity.
          </p>
        )}
      </div>
    </>
  );
}

export function Verify({ workspace, record, delivery, simulation }: Verification & { workspace: Workspace }) {
  const stored = delivery ? record.deliverableHash : record.termsHash;
  return (
    <div className="narrow">
      <Heading sub={simulation ? "Compare sample digests without reading a file." : "Check the copy you received outside Accord against the agreement record."}>
        Verify document
      </Heading>
      <div className="field-pair verify-fields">
        <label>
          Agreement
          <select
            name="agreement"
            value={String(record.id)}
            onChange={(e) =>
              navigate(link("verify", BigInt(e.target.value), { type: delivery ? "delivery" : "terms" }), true)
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
      <Comparison key={`${record.id}:${delivery}:${stored}`} record={record} delivery={delivery} simulation={simulation} />
      <a className="back" href={link("details", record.id)}>
        <Icon name="arrow-left" />
        Return to agreement
      </a>
    </div>
  );
}
