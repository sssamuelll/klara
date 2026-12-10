import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { i18nReady } from "./i18n";
import App from "./App";
import "./styles/global.css";
import "./styles/sistema.css"; // el vocabulario k-*; va justo después de global.css y antes que cualquier hoja de pantalla
import "./styles/native.css";

const rootEl = document.getElementById("root");
if (!rootEl) throw new Error("Root element not found");

// First paint waits for the initial language's chunk (a precached file, so
// a few ms): otherwise an English user would flash Spanish on every load.
void i18nReady.then(() => {
  ReactDOM.createRoot(rootEl).render(
    <React.StrictMode>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </React.StrictMode>
  );
});
