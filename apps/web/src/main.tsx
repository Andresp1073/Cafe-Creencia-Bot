import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "sileo";
import { App } from "./App";
import "./index.css";

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("No se encontró el elemento root del panel.");
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
    <Toaster position="top-center" options={{ styles: { title: "!normal-case" } }} />
  </StrictMode>,
);
