import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { mode } from "./hooks/navigation";
import "./styles/global.css";
import "./styles/records.css";
import "./styles/forms.css";

const root = createRoot(document.getElementById("root")!);

async function start() {
  const adapter = mode === "simulation"
    ? (await import("./blockchain/simulation")).createSimulation()
    : (await import("./blockchain/live")).createLive();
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
      <h1>Accord unavailable</h1>
      <p>Could not start the application.</p>
      <button className="primary" onClick={() => location.reload()}>
        Retry
      </button>
    </main>,
  );
});
