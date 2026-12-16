import { useEffect, useState, useSyncExternalStore } from "react";
import type { AccordAdapter, AgreementRecord, Transaction, Workspace, Write } from "./types/accord";
import { followLink, link, useRoute } from "./hooks/navigation";
import { ConnectionNotice, WalletControl } from "./components/Wallet";
import { TransactionDialog } from "./components/Transaction";
import { Agreements, Lookup, Overview } from "./pages/Agreements";
import { Details } from "./pages/Details";
import { Create } from "./pages/Create";
import { agreementId } from "./utils/agreements";
import { CopyValue, Empty, Heading } from "./components/common";
import { Verify } from "./pages/Verify";

const nav = [
  ["overview", "Overview"],
  ["agreements", "Agreements"],
  ["verify", "Verify document"],
] as const;

function Pages({
  workspace,
  adapter,
  route,
}: {
  workspace: Workspace & { transaction?: Transaction };
  adapter: AccordAdapter;
  route: ReturnType<typeof useRoute>;
}) {
  const [request, setRequest] = useState<{ write: Write; record?: AgreementRecord }>();
  const { view, id, query } = route;
  const delivery = query.get("type") === "delivery";
  const record = id === null ? undefined : workspace.records.find((a) => String(a.id) === id);
  const simulation = adapter.simulation;
  const target = agreementId(id);
  const waiting = !simulation && target !== undefined && !record && workspace.target !== target;
  const lookup = <Lookup workspace={workspace} missing live={!simulation} />;
  const loading = <p className="loading" role="status">Loading agreement #{String(target)}…</p>;
  function review(write: Write, record?: AgreementRecord) {
    setRequest({ write, record });
  }
  function page() {
    switch (view) {
      case "overview":
      case "activity":
        return <Overview workspace={workspace} activity={view === "activity"} />;
      case "agreements":
        return <Agreements workspace={workspace} query={query} live={!simulation} />;
      case "create":
        return (
          <Create
            workspace={workspace}
            simulation={simulation}
            review={review}
          />
        );
      case "details":
        return record ? (
          <Details
            key={id}
            workspace={workspace}
            simulation={simulation}
            record={record}
            review={(write) => review(write, record)}
          />
        ) : (
          waiting ? loading : lookup
        );
      case "verify": {
        if (id === null && !workspace.records.length) {
          return (
            <div className="narrow">
              <Heading>Verify document</Heading>
              <Empty title="No agreements for this wallet">
                <p>Look up a public agreement or switch to a wallet assigned to it.</p>
                <Lookup workspace={workspace} live={!simulation} />
              </Empty>
            </div>
          );
        }
        const selected =
          id === null
            ? (workspace.records.find((a) => a.status === "Submitted") ?? workspace.records[0])
            : record;
        return selected ? (
          <Verify
            record={selected}
            workspace={workspace}
            delivery={delivery}
            simulation={simulation}
          />
        ) : (
          waiting ? loading : lookup
        );
      }
      default:
        return (
          <>
            <h1>Page unavailable</h1>
            <a href={link("overview")}>Return to overview</a>
          </>
        );
    }
  }
  return (
    <>
      {page()}
      {request && (
        <TransactionDialog
          {...request}
          account={workspace.account}
          adapter={adapter}
          walletPending={workspace.transaction?.state === "pending"}
          close={() => setRequest(undefined)}
        />
      )}
    </>
  );
}

function SavedTransaction({ adapter, transaction }: { adapter: AccordAdapter; transaction?: Transaction }) {
  const [issue, setIssue] = useState<string>();
  if (!transaction || (transaction.state !== "pending" && transaction.state !== "unknown")) return null;
  return (
    <aside className="connection-banner" aria-label="Wallet request">
      <p role="status">
        {transaction.state === "pending"
          ? (transaction.hash ? "Transaction submitted. Waiting for confirmation…" : "Waiting for MetaMask approval…")
          : transaction.detail ?? "The previous transaction outcome is unknown."}
      </p>
      {transaction.hash && <CopyValue value={transaction.hash} label="saved transaction hash" />}
      {transaction.state === "unknown" && adapter.reconcile && (
        <details>
          <summary>Check a hash from MetaMask Activity</summary>
          <form onSubmit={async (event) => {
            event.preventDefault();
            const input = new FormData(event.currentTarget).get("hash");
            setIssue(await adapter.reconcile?.(String(input ?? "")));
          }}>
            <label>Transaction hash <input name="hash" maxLength={66} spellCheck={false} autoComplete="off" /></label>
            <button className="secondary">Check receipt</button>
            {issue && <p role="status">{issue}</p>}
          </form>
        </details>
      )}
    </aside>
  );
}

export function App({ adapter }: { adapter: AccordAdapter }) {
  const route = useRoute();
  const active =
    route.view === "activity"
      ? "overview"
      : route.view === "details" || route.view === "create"
        ? "agreements"
        : route.view;
  const target = route.view === "details" || route.view === "verify" ? agreementId(route.id) : undefined;
  const activity = route.view === "activity";
  useEffect(() => adapter.select?.(target, activity), [adapter, target, activity]);
  const wallet = useSyncExternalStore(adapter.subscribe, adapter.snapshot);
  return (
    <div onClick={followLink}>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="mast">
        <div className="mast-inner">
          <a className="brand" href={link("overview")} translate="no">
            <img src="/accord.svg" width="28" height="28" alt="" />
            Accord
          </a>
          <nav aria-label="Primary">
            {nav.map(([key, label]) => (
              <a href={link(key)} key={key} aria-current={active === key ? "page" : undefined}>
                {label}
              </a>
            ))}
          </nav>
          <WalletControl key={wallet.state} adapter={adapter} wallet={wallet} />
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        <SavedTransaction adapter={adapter} transaction={wallet.transaction} />
        {wallet.state === "connected" ? (
          <Pages adapter={adapter} route={route} key={wallet.account} workspace={wallet} />
        ) : (
          <ConnectionNotice adapter={adapter} wallet={wallet} />
        )}
      </main>
    </div>
  );
}
