import { useState } from "react";
import type { AccordAdapter, Address, Connection, Wallet } from "../types/accord";
import { date, short } from "../utils/agreements";
import { CopyValue, Dialog, Icon } from "./common";

const states = {
  connected: ["Connected", ""],
  loading: ["Loading agreements…", "Checking the network and the selected account…"],
  disconnected: ["Wallet disconnected", "Connect an account to see its agreements and balances."],
  missing: [
    "Wallet unavailable",
    "A compatible wallet is required for live use. This simulation does not use MetaMask.",
  ],
  wrongNetwork: ["Wrong network", "Choose the local Ganache network (chain 1337) before continuing."],
  networkError: [
    "Network unavailable",
    "The network could not be reached. No balances or actions are available.",
  ],
};

export function WalletControl({ adapter, wallet }: { adapter: AccordAdapter; wallet: Wallet }) {
  const [open, setOpen] = useState(false);
  const sim = adapter.simulation;
  const connected = wallet.state === "connected";
  const [account, chooseAccount] = useState<Address | undefined>();
  const [state, chooseState] = useState<Connection>("connected");
  const label = connected
    ? short(wallet.account)
    : wallet.state === "disconnected"
      ? "Connect wallet"
      : "Wallet";
  const network = connected ? "Test ETH" : states[wallet.state][0].replace("Wallet ", "");
  function show() {
    chooseState(wallet.state);
    chooseAccount(sim?.account);
    setOpen(true);
  }
  function apply() {
    if (!sim || !account) return;
    if (
      document.querySelector("form[data-dirty=true]") &&
      !window.confirm("Changing wallet will discard your draft. Continue?")
    )
      return;
    setOpen(false);
    sim.setWallet(state, account);
  }
  return (
    <div className="account">
      <span className="network" title={sim ? "Simulated Ganache · Chain 1337 · Test ETH" : network}>
        {sim ? "Simulation" : connected ? "Chain " + wallet.chainId : "Wallet"}
        <span> · {network}</span>
      </span>
      <button className="secondary wallet" onClick={show} aria-label={"Wallet settings, " + label}>
        <Icon name="wallet" />
        {label}
        <Icon name="chevron-down" size={14} />
      </button>
      {open && (
        <Dialog title={sim ? "Simulation settings" : "Wallet"} onClose={() => setOpen(false)}>
          {sim && (
            <p>
              Fictional accounts and test ETH. No signing or network requests. Reload to reset all
              changes.
            </p>
          )}
          {connected && (
            <div className="wallet-info">
              <strong>Current address</strong>
              <CopyValue value={wallet.account} label="wallet address" />
              <p>
                {sim ? "Simulated Ganache" : "Ganache"} · Chain {String(wallet.chainId)}
              </p>
            </div>
          )}
          {sim && (
            <>
              <label>
                Wallet account
                <select
                  name="wallet"
                  value={account}
                  onChange={(e) => chooseAccount(e.target.value as Address)}
                >
                  {sim.accounts.map((address, i) => (
                    <option value={address} key={address}>
                      {short(address)}
                      {i === 0 ? " · Default" : ""}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Connection state
                <select
                  name="connection"
                  value={state}
                  onChange={(e) => chooseState(e.target.value as Connection)}
                >
                  {Object.entries(states).map(([key, [name]]) => (
                    <option key={key} value={key}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              {connected && (
                <div className="clock">
                  <span>
                    Simulation clock
                    <br />
                    <strong>{date(wallet.now)} UTC</strong>
                  </span>
                  <button className="secondary" onClick={sim.advanceDay}>
                    Advance 24 hours
                  </button>
                </div>
              )}
              <div className="buttons end">
                <button className="primary" onClick={apply}>
                  Apply settings
                </button>
              </div>
            </>
          )}
        </Dialog>
      )}
    </div>
  );
}

export function ConnectionNotice({ adapter, state }: { adapter: AccordAdapter; state: Connection }) {
  const [title, copy] = states[state];
  return (
    <div className="narrow unavailable" role="status">
      <h1>{title}</h1>
      <p>{copy}</p>
      {state === "loading" ? (
        <div aria-hidden="true" className="skeleton">
          <i />
          <i />
          <i />
        </div>
      ) : (
        <button className="primary" onClick={adapter.connect}>
          {state === "disconnected"
            ? "Connect wallet"
            : adapter.simulation
              ? "Restore simulation"
              : "Retry"}
        </button>
      )}
    </div>
  );
}
