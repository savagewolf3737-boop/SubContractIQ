import { describe, expect, it } from "vitest";
import { validateEnv } from "../env";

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
