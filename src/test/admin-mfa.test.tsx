// @vitest-environment jsdom
// Admin two-step set-up and sign-in against a FAKE Supabase client. This does not test Supabase itself;
// the rule that only a multi-factor session may use admin functions is tested in supabase/tests/admin.test.ts.
import type { SupabaseClient } from "@supabase/supabase-js";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import AdminApp from "../admin/AdminApp";
import { describeError } from "../admin/describeError";

afterEach(cleanup);

type Factor = { id: string; factor_type: string; status: string };
const stale = (id: string): Factor => ({ id, factor_type: "totp", status: "unverified" });
const verified = (id: string): Factor => ({ id, factor_type: "totp", status: "verified" });
const staleOther = (id: string): Factor => ({ id, factor_type: "phone", status: "unverified" });

function fake(opts: {
  factors?: Factor[];
  listError?: object;
  enrollError?: object;
  unenrollError?: object;
  verifyError?: object;
  level?: "aal1" | "aal2";
  next?: "aal1" | "aal2";
} = {}) {
  let level = opts.level ?? "aal1";
  const order: string[] = [];
  const mfa = {
    getAuthenticatorAssuranceLevel: vi.fn(async () => ({ data: { currentLevel: level, nextLevel: opts.next ?? "aal1" } })),
    listFactors: vi.fn(async () => (opts.listError
      ? { data: null, error: opts.listError }
      : { data: { all: opts.factors ?? [], totp: (opts.factors ?? []).filter((f) => f.factor_type === "totp" && f.status === "verified") }, error: null })),
    unenroll: vi.fn(async ({ factorId }: { factorId: string }) => {
      order.push(`unenroll:${factorId}`);
      return opts.unenrollError ? { data: null, error: opts.unenrollError } : { data: { id: factorId }, error: null };
    }),
    enroll: vi.fn(async (_: { factorType: string; friendlyName?: string }) => {
      order.push("enroll");
      return opts.enrollError
        ? { data: null, error: opts.enrollError }
        : { data: { id: "new-factor", totp: { qr_code: "data:image/svg+xml;base64,AAAA", secret: "ABCDSECRET" } }, error: null };
    }),
    challenge: vi.fn(async () => ({ data: { id: "challenge-1" }, error: null })),
    verify: vi.fn(async () => {
      if (opts.verifyError) return { data: null, error: opts.verifyError };
      level = "aal2";
      return { data: {}, error: null };
    }),
  };
  const client = {
    auth: { getSession: vi.fn(async () => ({ data: { session: {} } })), signOut: vi.fn(async () => ({})), mfa },
    rpc: vi.fn(async (name: string) => ({
      data: name === "admin_overview"
        ? [{ companies_active: 0, companies_suspended: 0, subcontractors: 0, documents: 0, signups_last_7_days: 0 }]
        : [],
      error: null,
    })),
  };
  return { client, mfa, order };
}
const open = (f: ReturnType<typeof fake>, strict = false) => {
  const ui = <AdminApp client={f.client as unknown as SupabaseClient} />;
  render(strict ? <StrictMode>{ui}</StrictMode> : ui);
  return userEvent.setup();
};
const enrolScreen = () => screen.findByRole("heading", { name: "Set up two-step sign-in" });

describe("enrolment", () => {
  it("sends one enrolment request even under React StrictMode, with a unique friendly name", async () => {
    const f = fake();
    open(f, true);
    await enrolScreen();
    expect(await screen.findByAltText("QR code for your authenticator app")).toBeTruthy();
    expect(f.mfa.enroll).toHaveBeenCalledTimes(1);
    expect(f.mfa.enroll.mock.calls[0][0].factorType).toBe("totp");
    expect(f.mfa.enroll.mock.calls[0][0].friendlyName).toMatch(/^Authenticator \S+/);
  });
  it("uses a different name on every set-up", async () => {
    const names: string[] = [];
    for (let i = 0; i < 3; i++) {
      const f = fake();
      open(f);
      await screen.findByAltText("QR code for your authenticator app");
      names.push(f.mfa.enroll.mock.calls[0][0].friendlyName!);
      cleanup();
    }
    expect(new Set(names).size).toBe(3);
  });
  it("clears leftover unverified authenticators first, then enrols", async () => {
    const f = fake({ factors: [stale("old-1"), stale("old-2")] });
    open(f);
    await screen.findByAltText("QR code for your authenticator app");
    expect(f.order).toEqual(["unenroll:old-1", "unenroll:old-2", "enroll"]);
  });
  it("never removes a verified factor and does not enrol over it", async () => {
    const f = fake({ factors: [verified("keep-me"), stale("old-1")] });
    open(f);
    expect(await screen.findByText(/already set up/)).toBeTruthy();
    expect(f.mfa.unenroll).not.toHaveBeenCalled();
    expect(f.mfa.enroll).not.toHaveBeenCalled();
  });
  it("only touches unverified authenticator-app factors", async () => {
    const f = fake({ factors: [stale("totp-old"), staleOther("phone-old")] });
    open(f);
    await screen.findByAltText("QR code for your authenticator app");
    expect(f.mfa.unenroll.mock.calls.map((c) => c[0].factorId)).toEqual(["totp-old"]);
  });
  it("stops, and says why, if a leftover cannot be cleared", async () => {
    const f = fake({ factors: [stale("old-1")], unenrollError: { message: "nope", code: "bad_jwt", status: 401 } });
    open(f);
    expect(await screen.findByText(/Could not clear an unfinished set-up: nope \(code: bad_jwt, HTTP 401\)/)).toBeTruthy();
    expect(f.mfa.enroll).not.toHaveBeenCalled();
  });
  it("shows Supabase's real code and message when enrolment is refused, and nothing sensitive", async () => {
    const f = fake({
      enrollError: { message: "A factor with the friendly name already exists", code: "mfa_factor_name_conflict", status: 422, session: { access_token: "SECRET-TOKEN" } },
    });
    open(f);
    const text = (await screen.findByText(/Could not start set-up/)).textContent!;
    expect(text).toContain("A factor with the friendly name already exists");
    expect(text).toContain("code: mfa_factor_name_conflict");
    expect(text).toContain("HTTP 422");
    expect(document.body.textContent).not.toContain("SECRET-TOKEN");
  });
  it("reports a failure to list factors", async () => {
    open(fake({ listError: { message: "down", status: 500 } }));
    expect(await screen.findByText(/Could not check your existing factors: down \(HTTP 500\)/)).toBeTruthy();
  });
  it("confirms with the new factor and the typed code, then opens the panel only once the session is multi-factor", async () => {
    const f = fake();
    const user = open(f);
    await screen.findByAltText("QR code for your authenticator app");
    await user.type(screen.getByLabelText("6-digit code"), " 123456 ");
    await user.click(screen.getByRole("button", { name: "Confirm" }));
    expect(f.mfa.challenge).toHaveBeenCalledWith({ factorId: "new-factor" });
    expect(f.mfa.verify).toHaveBeenCalledWith({ factorId: "new-factor", challengeId: "challenge-1", code: "123456" });
    expect(await screen.findByRole("heading", { name: "Admin" })).toBeTruthy();
  });
  it("shows why a code was refused and stays on the screen", async () => {
    const f = fake({ verifyError: { message: "Invalid TOTP code entered", code: "mfa_verification_failed", status: 400 } });
    const user = open(f);
    await screen.findByAltText("QR code for your authenticator app");
    await user.type(screen.getByLabelText("6-digit code"), "000000");
    await user.click(screen.getByRole("button", { name: "Confirm" }));
    expect(await screen.findByText(/Invalid TOTP code entered \(code: mfa_verification_failed, HTTP 400\)/)).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Admin" })).toBeNull();
    expect(f.client.rpc).not.toHaveBeenCalled();
  });
});

describe("later sign-ins and error text", () => {
  it("asks for a code, never re-enrols, when a verified factor exists", async () => {
    const f = fake({ factors: [verified("v1")], next: "aal2" });
    open(f);
    expect(await screen.findByRole("heading", { name: "Enter your code" })).toBeTruthy();
    expect(f.mfa.enroll).not.toHaveBeenCalled();
    expect(f.mfa.unenroll).not.toHaveBeenCalled();
    expect(f.client.rpc).not.toHaveBeenCalled();
  });
  it("describes errors from the message, code and status only", () => {
    expect(describeError({ message: "m", code: "c", status: 422, access_token: "T", session: { refresh_token: "R" } })).toBe("m (code: c, HTTP 422)");
    expect(describeError({ message: "only message" })).toBe("only message");
    expect(describeError(null)).toBe("Unknown error");
    expect(describeError({ message: "x".repeat(500) }).length).toBe(200);
  });
});
