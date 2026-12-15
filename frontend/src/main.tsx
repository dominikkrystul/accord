import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { mode } from "./hooks/navigation";
import "./styles/global.css";
import "./styles/records.css";
import "./styles/forms.css";

const root = createRoot(document.getElementById("root")!);

async function start() {
  if (mode !== "simulation") {
    root.render(
      <main className="narrow unavailable">
        <h1>Live connection unavailable</h1>
        <p>
          Accord has no live wallet or contract adapter configured. No balances or transactions are
          available.
        </p>
        <a className="primary" href="?mode=simulation">
          Open simulation
        </a>
      </main>,
    );
    return;
  }
  const { createSimulation } = await import("./blockchain/simulation");
  const adapter = createSimulation();
  root.render(
    <StrictMode>
      <App adapter={adapter} />
    </StrictMode>,
  );
}

start().catch((error) => {
  console.error("Unable to start Accord", error);
  root.render(
    <main className="narrow unavailable" role="alert">
      <h1>Simulation unavailable</h1>
      <p>Could not load the example agreements.</p>
      <button className="primary" onClick={() => location.reload()}>
        Retry
      </button>
    </main>,
  );
});
