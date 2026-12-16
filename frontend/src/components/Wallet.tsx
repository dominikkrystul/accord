import { useState } from "react";
import type { AccordAdapter, Address, Connection, Wallet } from "../types/accord";
import { date, short } from "../utils/agreements";
import { Amount, CopyValue, Dialog, Icon } from "./common";

const states = {
  connected: ["Connected", ""],
  loading: ["Loading agreements…", "Checking the network and the selected account…"],
  disconnected: ["Wallet disconnected", "Connect a disposable MetaMask account to view agreements and balances. Connecting only requests account access."],
  missing: [
    "Wallet unavailable",
    "Install or enable the MetaMask extension in this browser, then retry with a disposable test wallet.",
  ],
  wrongNetwork: ["Wrong network", "Switch MetaMask to local Ganache (chain 1337) to view agreements. Use test ETH only."],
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
  const label = connected ? short(wallet.account) : "Wallet";
  const network = connected ? "Test ETH" : states[wallet.state][0];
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
      <span className={"network" + (connected && !sim ? " connected" : "")}>
        {sim ? "Simulation" : connected ? "Local Ganache" : "Test network only"}
        {(connected || sim) && <span> · {network}</span>}
      </span>
      {(connected || sim) && (
        <button className="secondary wallet" onClick={show} aria-label={"Wallet settings, " + label} aria-haspopup="dialog">
          <Icon name="wallet" />
          <span translate="no">{label}</span>
          <Icon name="chevron-down" size={14} />
        </button>
      )}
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
              {wallet.balance !== undefined && (
                <div className="review-head">
                  <strong>Wallet balance in test ETH</strong>
                  <Amount value={wallet.balance} />
                </div>
              )}
              <strong>Connected account</strong>
              <CopyValue value={wallet.account} label="wallet address" />
              <p>
                {sim ? "Simulated Ganache" : "Ganache"} · Chain {String(wallet.chainId)}
              </p>
              {!sim && <p>Switch accounts in MetaMask to see another wallet’s agreements.</p>}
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
      {state !== "loading" && (
        <Icon name={state === "wrongNetwork" || state === "networkError" ? "world" : state === "deploymentError" ? "alert-circle" : "wallet"} size={28} />
      )}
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
          <button className={state === "wrongNetwork" ? "secondary" : "primary"} onClick={state === "disconnected" ? adapter.connect : adapter.retry ?? adapter.connect}>
            {state === "disconnected" ? "Connect wallet" : adapter.simulation ? "Restore simulation" : "Retry"}
          </button>
        </div>
      )}
    </div>
  );
}
