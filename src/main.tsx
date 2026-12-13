import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import ConfigError from "./ConfigError";
import { validateEnv } from "./env";

const env = validateEnv();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {env.ok ? <App /> : <ConfigError missing={env.missing} />}
  </StrictMode>,
);
