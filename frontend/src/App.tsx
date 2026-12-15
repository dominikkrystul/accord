import { useState, useSyncExternalStore } from "react";
import type { AccordAdapter, AgreementRecord, Workspace, Write } from "./types/accord";
import { followLink, link, useRoute } from "./hooks/navigation";
import { ConnectionNotice, WalletControl } from "./components/Wallet";
import { TransactionDialog } from "./components/Transaction";
import { Agreements, Lookup, Overview } from "./pages/Agreements";
import { Details } from "./pages/Details";
import { Create } from "./pages/Create";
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
  workspace: Workspace;
  adapter: AccordAdapter;
  route: ReturnType<typeof useRoute>;
}) {
  const [request, setRequest] = useState<{ write: Write; record?: AgreementRecord }>();
  const { view, id, query } = route;
  const delivery = query.get("type") === "delivery";
  const record = id === null ? undefined : workspace.records.find((a) => String(a.id) === id);
  const simulation = adapter.simulation;
  function page() {
    switch (view) {
      case "overview":
      case "activity":
        return <Overview workspace={workspace} activity={view === "activity"} />;
      case "agreements":
        return <Agreements workspace={workspace} query={query} />;
      case "create":
        return (
          <Create
            workspace={workspace}
            simulation={simulation}
            review={(write) => setRequest({ write })}
          />
        );
      case "details":
        return record ? (
          <Details
            key={id}
            workspace={workspace}
            simulation={simulation}
            record={record}
            review={(write) => setRequest({ write, record })}
          />
        ) : (
          <Lookup workspace={workspace} missing />
        );
      case "verify": {
        const selected =
          id === null
            ? (workspace.records.find((a) => a.status === "Submitted") ?? workspace.records[0])
            : record;
        return selected ? (
          <Verify
            key={String(selected.id) + delivery}
            record={selected}
            workspace={workspace}
            delivery={delivery}
            simulation={simulation}
          />
        ) : (
          <Lookup workspace={workspace} missing />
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
          close={() => setRequest(undefined)}
        />
      )}
    </>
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
          <WalletControl adapter={adapter} wallet={wallet} />
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        {wallet.state === "connected" ? (
          <Pages adapter={adapter} route={route} key={wallet.account} workspace={wallet} />
        ) : (
          <ConnectionNotice adapter={adapter} state={wallet.state} />
        )}
      </main>
    </div>
  );
}
