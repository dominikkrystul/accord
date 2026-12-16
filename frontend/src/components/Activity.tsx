import { useState } from "react";
import type { AgreementRecord, ContractEvent, Receipt } from "../types/accord";
import { link } from "../hooks/navigation";
import { date, money, same, settlementReason } from "../utils/agreements";
import { CopyValue, Disclosure, Empty } from "./common";

function description(event: ContractEvent, txn: Receipt, a: AgreementRecord) {
  switch (event.name) {
    case "AgreementCreated":
      return "Agreement created";
    case "AgreementAccepted":
      return "Terms accepted";
    case "AgreementCancelled":
      return "Agreement cancelled";
    case "AgreementFunded":
      return "Escrow funded · " + money(event.amount) + " ETH";
    case "DeliverableSubmitted":
      return "Delivery submitted";
    case "DisputeRaised":
      return "Dispute raised";
    case "AgreementSettled":
      return "Settled · " + settlementReason(txn, a.id);
    case "FundsWithdrawn":
      return (
        (same(event.recipient, a.client) ? "Client" : "Provider") +
        " withdrew " +
        money(event.amount) +
        " ETH"
      );
    default:
      return "Settlement details";
  }
}

export function Activity({
  records,
  overview = false,
  issue,
}: {
  records: readonly AgreementRecord[];
  overview?: boolean;
  issue?: string;
}) {
  const [limit, setLimit] = useState(8);
  const entries = records
    .flatMap((a) => a.history.map((txn) => ({ a, txn })))
    .reverse()
    .sort(({ txn: a }, { txn: b }) => {
      const first = a.block !== undefined && b.block !== undefined ? a.block : a.timestamp;
      const second = a.block !== undefined && b.block !== undefined ? b.block : b.timestamp;
      const delta = first - second || (a.index ?? 0n) - (b.index ?? 0n);
      return delta > 0n ? -1 : delta < 0n ? 1 : 0;
    });
  if (records.length && !issue && !entries.length)
    return <p className="loading" role="status">Loading activity…</p>;
  if (!entries.length)
    return issue ? <p role="status">{issue}</p> : (
      <Empty title="No activity yet">
        <p>Confirmed agreement changes will appear here.</p>
      </Empty>
    );
  return (
    <div className={"activity" + (overview ? " feed" : "")}>
      {issue && <p role="status">{issue}</p>}
      {entries.slice(0, limit).map(({ a, txn }) => {
        const events = txn.events.filter((event) => event.id === a.id);
        const primary = events.find((e) => e.name === "AgreementSettled") ?? events[0];
        if (!primary) return null;
        return (
          <div className="event" key={a.id + ":" + txn.hash}>
            {overview && (
              <a href={link("details", a.id)}>
                <span>#{String(a.id)}</span> <bdi title={a.title}>{a.title}</bdi>
              </a>
            )}
            <Disclosure
              title={
                <>
                  <span>{description(primary, txn, a)}</span>
                  <time>{date(txn.timestamp)} UTC</time>
                </>
              }
            >
              <div className="event-info">
                <small>{events.map((e) => e.name).join(" · ")}</small>
                <strong>Transaction sender</strong>
                <CopyValue label="transaction sender" value={txn.sender} />
                <strong>Transaction hash</strong>
                <CopyValue label="transaction hash" value={txn.hash} />
              </div>
            </Disclosure>
          </div>
        );
      })}
      {entries.length > limit && (
        <button className="text" onClick={() => setLimit(limit + 8)}>
          Show more activity
        </button>
      )}
    </div>
  );
}
