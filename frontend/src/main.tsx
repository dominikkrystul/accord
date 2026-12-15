import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/global.css";

const root = document.getElementById("root");

if (!root) {
  throw new Error("Accord root element is missing.");
}

createRoot(root).render(
  <StrictMode>
    <main>
      <h1>Accord</h1>
      <p>Programmable business agreements.</p>
    </main>
  </StrictMode>,
);
