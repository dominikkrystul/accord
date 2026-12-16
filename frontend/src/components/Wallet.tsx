import { useState } from "react";
import type { AccordAdapter, Address, Connection, Wallet } from "../types/accord";
import { date, money, short } from "../utils/agreements";
import { CopyValue, Dialog, Icon } from "./common";

const states = {
  connected: ["Connected", ""],
  loading: ["Loading agreements…", "Checking the network and the selected account…"],
  disconnected: ["Wallet disconnected", "Connect an account to see its agreements and balances."],
  missing: [
    "Wallet unavailable",
    "Open this local application in a browser with MetaMask installed.",
  ],
  wrongNetwork: ["Wrong network", "Choose the local Ganache network (chain 1337) before continuing."],
  deploymentError: ["Accord deployment unavailable", "Verify the local contract deployment and configuration."],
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
    if (!sim && wallet.state === "disconnected") return adapter.connect();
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
        {sim ? "Simulation" : "Local Ganache"}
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
              {wallet.balance !== undefined && <p><strong>{money(wallet.balance)} test ETH</strong> in this wallet</p>}
              {!sim && <p>Use MetaMask to select a different account.</p>}
            </div>
          )}
          {!connected && !sim && (
            <>
              <p>{wallet.detail ?? states[wallet.state][1]}</p>
              {wallet.state === "wrongNetwork" && <button className="primary" onClick={adapter.switchNetwork}>Switch to local Ganache</button>}
            </>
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
                  {Object.entries(states).filter(([key]) => key !== "deploymentError").map(([key, [name]]) => (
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

export function ConnectionNotice({ adapter, wallet }: { adapter: AccordAdapter; wallet: Exclude<Wallet, { state: "connected" }> }) {
  const { state, detail } = wallet;
  const [title, copy] = states[state];
  return (
    <div className="narrow unavailable" role="status">
      <h1>{title}</h1>
      <p>{detail ?? copy}</p>
      {state === "loading" ? (
        <div aria-hidden="true" className="skeleton">
          <i />
          <i />
          <i />
        </div>
      ) : (
        <div className="buttons">
          {state === "wrongNetwork" && adapter.switchNetwork && (
            <button className="primary" onClick={adapter.switchNetwork}>Switch to local Ganache</button>
          )}
          <button className="secondary" onClick={state === "disconnected" ? adapter.connect : adapter.retry ?? adapter.connect}>
            {state === "disconnected" ? "Connect wallet" : adapter.simulation ? "Restore simulation" : "Retry"}
          </button>
        </div>
      )}
    </div>
  );
}
