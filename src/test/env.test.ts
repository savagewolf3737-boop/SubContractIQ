import { describe, expect, it } from "vitest";
import { isAppOpen, validateEnv } from "../env";

const jwt = (role: string) => `x.${btoa(JSON.stringify({ role }))}.y`;
const check = (key: string) =>
  validateEnv({ VITE_SUPABASE_URL: "http://localhost", VITE_SUPABASE_ANON_KEY: key }).ok;

describe("configuration check", () => {
  it("accepts public keys", () => {
    expect(check(jwt("anon"))).toBe(true);
    expect(check("sb_publishable_dummy")).toBe(true);
  });
  it("refuses empty and secret keys", () => {
    expect(check("  ")).toBe(false);
    expect(check(jwt("service_role"))).toBe(false);
    expect(check("sb_secret_dummy")).toBe(false);
  });
});

describe("app opening rule", () => {
  it("is open when developing", () => expect(isAppOpen({ DEV: true })).toBe(true));
  it("is closed in production by default", () => {
    expect(isAppOpen({ DEV: false })).toBe(false);
    expect(isAppOpen({ DEV: false, VITE_APP_ENABLED: "" })).toBe(false);
    expect(isAppOpen({ DEV: false, VITE_APP_ENABLED: "yes" })).toBe(false);
  });
  it("opens in production only when switched on", () =>
    expect(isAppOpen({ DEV: false, VITE_APP_ENABLED: "true" })).toBe(true));
});
