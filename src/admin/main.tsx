import { createClient } from "@supabase/supabase-js";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../index.css";
import ConfigError from "../ConfigError";
import { validateEnv } from "../env";
import AdminApp from "./AdminApp";
import { isAdminOpen } from "./adminEnv";
import { Card } from "../ui";

const root = createRoot(document.getElementById("root")!);
const env = isAdminOpen() ? validateEnv() : null;

if (!env) {
  root.render(<Card title="Not available">This page is not available.</Card>);
} else if (!env.ok) {
  root.render(<ConfigError missing={env.missing} />);
} else {
  const client = createClient(env.values.VITE_SUPABASE_URL, env.values.VITE_SUPABASE_ANON_KEY);
  root.render(<StrictMode><AdminApp client={client} /></StrictMode>);
}
