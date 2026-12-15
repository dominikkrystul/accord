import { createRoot } from "react-dom/client";
import { me, records, short, wallets } from "./fixtures";
import { CopyValue, Heading, Icon, link, More, query, view } from "./common";
import { Agreements, create, Overview } from "./overview";
import { Create } from "./create";
import { Detail, Lookup, Verify } from "./details";
import "./style.css";
import mark from "./assets/accord.svg";

const options = {
  connected: [
    "Connected",
    "Access lets Accord see the selected address. Each transaction requires separate confirmation.",
  ],
  disconnected: [
    "Connect wallet",
    "Choose Connect wallet to request account access in MetaMask. No agreement data has loaded.",
  ],
  missing: [
    "MetaMask unavailable",
    "Install MetaMask from its official site, then reopen Accord. Never share a recovery phrase.",
  ],
  network: [
    "Wrong network",
    "Select local Ganache, chain 1337, in MetaMask. Actions are unavailable until the deployment is verified.",
  ],
  loading: ["Checking deployment…", "Reading the network, contract code and agreements…"],
  failed: [
    "Deployment unavailable",
    "No matching contract was found. Check the local migration and network, then retry.",
  ],
  changed: [
    "Account changed",
    "Previous agreements and permissions have been cleared. Check the new wallet before continuing.",
  ],
  empty: [
    "No agreements yet",
    "This address has no assigned agreements. Create an agreement or ask the client to check your address.",
  ],
};
function Wallet() {
  const key = Object.keys(options).find((x) => x === query.get("state")) as
    keyof typeof options | undefined;
  const state = key || "connected";
  const [title, body] = options[state];
  return (
    <div className="narrow">
      <Heading sub="Fictional accounts only. This preview has no wallet access.">Wallet</Heading>
      <label>
        Preview connection state
        <select
          name="connection"
          value={state}
          onChange={(e) => location.assign(link("wallet", undefined, "&state=" + e.target.value))}
        >
          {Object.entries(options).map(([k, [label]]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <section className="notice">
        <h2>{title}</h2>
        <p>{body}</p>
        {state === "loading" && (
          <div className="skeleton" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
        )}
        {["changed", "empty", "connected"].includes(state) && (
          <>
            <strong>Ganache · 1337</strong>
            <CopyValue label="wallet address" value={state === "connected" ? me : wallets[8]} />
            <p>{state === "connected" ? "18.62" : "10.00"} test ETH in wallet</p>
          </>
        )}
        {state === "connected" ? (
          <More to={link("wallet", undefined, "&state=changed")}>Preview account switch</More>
        ) : state === "empty" ? (
          create
        ) : state === "changed" ? (
          <More to={link("wallet", undefined, "&state=empty")}>Preview refreshed account</More>
        ) : (
          state !== "loading" && (
            <More to={link("wallet")}>
              {state === "disconnected" ? "Connect wallet (preview)" : "Preview recovery"}
            </More>
          )
        )}
      </section>
    </div>
  );
}
const nav = [
  ["overview", "Overview"],
  ["agreements", "Agreements"],
  ["verify", "Verify document"],
];

function Shell() {
  const a = records.find((x) => x.id === Number(query.get("id") ?? 126));
  const active = ["details", "public", "create"].includes(view)
    ? "agreements"
    : view === "activity"
      ? "overview"
      : view;
  const page = {
    overview: <Overview />,
    activity: <Overview showActivity />,
    agreements: <Agreements />,
    public: <Lookup />,
    create: <Create />,
    wallet: <Wallet />,
    details: a ? <Detail a={a} /> : <Lookup />,
    verify: a ? <Verify a={a} /> : <Lookup />,
  };
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="mast">
        <div className="mastInner">
          <a className="brand" href={link("overview")} translate="no">
            <img src={mark} width="28" height="28" alt="" />
            Accord
          </a>
          <nav aria-label="Primary">
            {nav.map(([key, label]) => (
              <a key={key} href={link(key)} aria-current={active === key ? "page" : undefined}>
                {label}
              </a>
            ))}
          </nav>
          <div className="account">
            <span>Demo · Test ETH</span>
            <a
              href={link("wallet")}
              aria-label="Wallet preview"
              aria-current={view === "wallet" ? "page" : undefined}
            >
              <Icon name="wallet" size={17} />
              {view === "wallet" ? "Wallet" : short(me)}
            </a>
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        {page[view as keyof typeof page] ?? <Overview />}
      </main>
    </>
  );
}
document.title = "Accord · " + (nav.find(([key]) => key === view)?.[1] ?? view) + " | Design preview";
createRoot(document.getElementById("root")!).render(<Shell />);
