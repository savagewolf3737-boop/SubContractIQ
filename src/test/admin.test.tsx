// @vitest-environment jsdom
// The admin screens against a fake client (this does not test Supabase; the database rules are tested in supabase/tests/admin.test.ts).
import type { SupabaseClient } from "@supabase/supabase-js";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import AdminApp from "../admin/AdminApp";
import { isAdminOpen } from "../admin/adminEnv";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const company = { id: "c1", name: "Test Builders", owner_email: "owner@example.com", status: "active", created_at: "2026-12-01T00:00:00Z", subcontractors: 3, documents: 7, last_activity: null, subscription_status: "active" };

function fake({ session = true, level = "aal2", next = "aal2", refuse = false } = {}) {
  const rpc = vi.fn(async (name: string) => {
    if (refuse) return { data: null, error: { message: "Not permitted" } };
    if (name === "admin_overview") return { data: [{ companies_active: 1, companies_suspended: 0, subcontractors: 3, documents: 7, signups_last_7_days: 2 }], error: null };
    if (name === "admin_companies") return { data: [company], error: null };
    return { data: null, error: null };
  });
  const client = {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: session ? {} : null } })),
      signOut: vi.fn(async () => ({})),
      mfa: { getAuthenticatorAssuranceLevel: vi.fn(async () => ({ data: { currentLevel: level, nextLevel: next } })) },
    },
    rpc,
  };
  return { client, rpc };
}
const open = (f = fake()) => {
  render(<AdminApp client={f.client as unknown as SupabaseClient} />);
  return { ...f, user: userEvent.setup() };
};

describe("admin panel", () => {
  it("is closed unless explicitly enabled outside development", () => {
    expect(isAdminOpen({ DEV: false })).toBe(false);
    expect(isAdminOpen({ DEV: false, VITE_ADMIN_ENABLED: "true" })).toBe(true);
    expect(isAdminOpen({ DEV: true })).toBe(true);
  });
  it("asks for sign-in when there is no session", async () => {
    const { rpc } = open(fake({ session: false }));
    expect(await screen.findByRole("heading", { name: "Admin sign in" })).toBeTruthy();
    expect(rpc).not.toHaveBeenCalled();
  });
  it("asks for the second step before showing anything, when a password-only session exists", async () => {
    const { rpc } = open(fake({ level: "aal1", next: "aal2" }));
    expect(await screen.findByRole("heading", { name: "Enter your code" })).toBeTruthy();
    expect(rpc).not.toHaveBeenCalled();
  });
  it("shows only counts and company details, and suspends with a recorded reason", async () => {
    const { rpc, user } = open();
    expect(await screen.findByText("Test Builders")).toBeTruthy();
    expect(screen.getByText("owner@example.com")).toBeTruthy();
    vi.spyOn(window, "prompt").mockReturnValue("Customer asked us to pause");
    await user.click(screen.getByRole("button", { name: "Suspend" }));
    expect(rpc).toHaveBeenCalledWith("admin_set_company_status", { target_company: "c1", new_status: "suspended", reason: "Customer asked us to pause" });
    expect(await screen.findByText("Test Builders is now suspended.")).toBeTruthy();
  });
  it("does nothing if the reason prompt is cancelled", async () => {
    const { rpc, user } = open();
    await screen.findByText("Test Builders");
    vi.spyOn(window, "prompt").mockReturnValue(null);
    await user.click(screen.getByRole("button", { name: "Suspend" }));
    expect(rpc).not.toHaveBeenCalledWith("admin_set_company_status", expect.anything());
  });
  it("shows a refusal for someone who is not an administrator", async () => {
    open(fake({ refuse: true }));
    expect((await screen.findByText("Not permitted.")).textContent).toBe("Not permitted.");
    expect(screen.queryByText("Test Builders")).toBeNull();
  });
});
