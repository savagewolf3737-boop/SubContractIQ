import { createClient } from "@supabase/supabase-js";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import "./index.css";
import App from "./App";
import { AuthProvider } from "./auth";
import ConfigError from "./ConfigError";
import { validateEnv } from "./env";

const env = validateEnv();
const root = createRoot(document.getElementById("root")!);

if (!env.ok) {
  root.render(<ConfigError missing={env.missing} />);
} else {
  const client = createClient(env.values.VITE_SUPABASE_URL, env.values.VITE_SUPABASE_ANON_KEY);
  root.render(
    <StrictMode>
      <AuthProvider client={client}>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </AuthProvider>
    </StrictMode>,
  );
}
