import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { restore } from "./workspace";
import "./index.css";
import "./gallery/gallery.css";

const initial = await restore().catch(() => undefined);
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App initial={initial} />
  </React.StrictMode>,
);
