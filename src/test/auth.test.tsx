// @vitest-environment jsdom
// Screen behaviour against a FAKE Supabase client. This does not test Supabase.
import type { SupabaseClient } from "@supabase/supabase-js";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import { AuthProvider, needsPasswordFromHash, type Account } from "../auth";
import { isSignupOpen, showDevBanner } from "../env";

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

const session = { user: { id: "u1", email: "dummy@example.com" } };

function fake({ signedIn = false, account = null as Account | null, rpcFails = false, subscription = null as { status: string; current_period_end: string | null } | null } = {}) {
  let listener: (event: string, s: unknown) => void = () => {};
  let current = account;
  const auth = {
    onAuthStateChange: vi.fn((cb) => {
      listener = cb;
      cb("INITIAL_SESSION", signedIn ? session : null);
      return { data: { subscription: { unsubscribe() {} } } };
    }),
    signInWithPassword: vi.fn(async ({ password }) => {
      if (password === "wrong") return { error: { message: "Invalid login credentials" } };
      listener("SIGNED_IN", session);
      return { error: null };
    }),
    signUp: vi.fn(async () => ({ error: null })),
    signOut: vi.fn(async () => {
      listener("SIGNED_OUT", null);
      return { error: null };
    }),
    resetPasswordForEmail: vi.fn(async () => ({ error: null })),
    updateUser: vi.fn(async () => ({ error: null })),
  };
  const rpc = vi.fn(async (name: string, args?: { company_name: string }) => {
    if (rpcFails) return { data: null, error: { message: "down" } };
    if (name === "my_subscription") return { data: subscription ? [subscription] : [], error: null };
    if (name === "create_company") {
      current = { company_id: "c1", company_name: args!.company_name, company_status: "active", role: "owner" };
      return { data: "c1", error: null };
    }
    return { data: current ? [current] : [], error: null };
  });
  // Signed-in screens load records; these tests only need them to be empty.
  const empty = { order: () => empty, range: async () => ({ data: [], error: null, count: 0 }) };
  const functions = { invoke: vi.fn(async () => ({ data: { url: "https://checkout.example/test" }, error: null })) };
  return { auth, rpc, functions, from: () => ({ select: () => empty }) };
}

function open(path: string, client = fake(), arrivalHash = "") {
  render(
    <AuthProvider client={client as unknown as SupabaseClient} arrivalHash={arrivalHash}>
      <MemoryRouter initialEntries={[path]}>
        <App />
      </MemoryRouter>
    </AuthProvider>,
  );
  return { client, user: userEvent.setup() };
}

const heading = (name: string) => screen.findByRole("heading", { name });
const company: Account = { company_id: "c1", company_name: "Test Builders", company_status: "active", role: "owner" };

describe("protected routes", () => {
  it("sends a visitor to log in", async () => {
    const { client } = open("/");
    expect(await heading("Log in")).toBeTruthy();
    expect(client.rpc).not.toHaveBeenCalled();
  });
  it("sends a signed-in user away from the login page", async () => {
    open("/login", fake({ signedIn: true, account: company }));
    expect(await heading("Dashboard")).toBeTruthy();
  });
});

describe("log in and out", () => {
  it("shows an error, then signs in, then signs out", async () => {
    const { user } = open("/login", fake({ account: company }));
    await user.type(screen.getByLabelText("Email"), "dummy@example.com");
    await user.type(screen.getByLabelText("Password"), "wrong");
    await user.click(screen.getByRole("button", { name: "Log in" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Invalid login credentials");

    await user.clear(screen.getByLabelText("Password"));
    await user.type(screen.getByLabelText("Password"), "a-long-dummy-password");
    await user.click(screen.getByRole("button", { name: "Log in" }));
    expect(await heading("Dashboard")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Log out" }));
    expect(await heading("Log in")).toBeTruthy();
  });
});

describe("invite-only access", () => {
  it("reads the flags strictly", () => {
    expect(isSignupOpen({ VITE_SIGNUP_OPEN: "true" } as never)).toBe(true);
    expect(isSignupOpen({ VITE_SIGNUP_OPEN: "" } as never)).toBe(false);
    expect(isSignupOpen({} as never)).toBe(false);
    expect(showDevBanner({ DEV: false } as never)).toBe(false);
    expect(showDevBanner({ DEV: true } as never)).toBe(true);
    expect(showDevBanner({ DEV: false, VITE_SHOW_DEV_BANNER: "true" } as never)).toBe(true);
  });
  it("shows no registration form and no sign-up link by default", async () => {
    vi.stubEnv("VITE_SIGNUP_OPEN", "");
    const { client } = open("/register");
    expect(await heading("Access is by invitation")).toBeTruthy();
    expect(screen.queryByLabelText("Email")).toBeNull();
    expect(client.auth.signUp).not.toHaveBeenCalled();
    cleanup();
    open("/login");
    expect(await heading("Log in")).toBeTruthy();
    expect(screen.queryByText("Create an account")).toBeNull();
  });
  it("hides the development banner outside development", async () => {
    vi.stubEnv("DEV", false);
    vi.stubEnv("VITE_SHOW_DEV_BANNER", "");
    open("/login");
    await heading("Log in");
    expect(screen.queryByText(/Dummy data only/)).toBeNull();
  });
  it("recognises invite and recovery links only", () => {
    expect(needsPasswordFromHash("#access_token=a&type=invite")).toBe(true);
    expect(needsPasswordFromHash("#access_token=a&type=recovery")).toBe(true);
    expect(needsPasswordFromHash("#access_token=a&type=signup")).toBe(false);
    expect(needsPasswordFromHash("")).toBe(false);
  });
  it("sends an invited user to choose a password before anything else, then on", async () => {
    const { client, user } = open("/", fake({ signedIn: true }), "#access_token=a&type=invite");
    expect(await heading("Choose a new password")).toBeTruthy();
    for (const label of [/^New password/, /^Confirm/]) await user.type(screen.getByLabelText(label), "a-long-dummy-password");
    await user.click(screen.getByRole("button", { name: "Save new password" }));
    expect(await screen.findByText("Your password has been changed.")).toBeTruthy();
    expect(client.auth.updateUser).toHaveBeenCalledWith({ password: "a-long-dummy-password" });
    await user.click(screen.getByRole("link", { name: "Continue" }));
    expect(await screen.findByLabelText(/Company name/)).toBeTruthy();
  });
});

describe("registration", () => {
  it("rejects a short password without calling Supabase, then accepts a long one", async () => {
    vi.stubEnv("VITE_SIGNUP_OPEN", "true");
    const { client, user } = open("/register");
    const fill = async (password: string) => {
      for (const label of [/^Password/, "Confirm password"]) {
        await user.clear(screen.getByLabelText(label));
        await user.type(screen.getByLabelText(label), password);
      }
      await user.click(screen.getByRole("button", { name: "Create account" }));
    };
    await user.type(screen.getByLabelText("Email"), "dummy@example.com");
    await fill("short");
    expect((await screen.findByRole("alert")).textContent).toContain("at least 12");
    expect(client.auth.signUp).not.toHaveBeenCalled();
    await fill("a-long-dummy-password");
    expect((await screen.findByRole("status")).textContent).toContain("Check your email");
    // The confirmation link must land inside the app, which lives under /app.
    const call = (client.auth.signUp.mock.calls as unknown as [{ options: { emailRedirectTo: string } }][])[0][0];
    expect(new URL(call.options.emailRedirectTo).pathname).toBe("/app/");
  });
});

describe("subscription", () => {
  it("offers to subscribe when there is no subscription, and starts checkout", async () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign });
    const { client, user } = open("/account", fake({ signedIn: true, account: company }));
    expect(await screen.findByText("Not subscribed")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /Subscribe/ }));
    expect(client.functions.invoke).toHaveBeenCalledWith("stripe-checkout");
    expect(assign).toHaveBeenCalledWith("https://checkout.example/test");
    vi.unstubAllGlobals();
  });
  it("offers billing management, not a second checkout, when subscribed", async () => {
    open("/account", fake({ signedIn: true, account: company, subscription: { status: "active", current_period_end: "2027-01-17T00:00:00Z" } }));
    expect(await screen.findByRole("button", { name: /Manage or cancel/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Subscribe/ })).toBeNull();
  });
  it("never offers a second checkout while a payment is awaiting confirmation, even after a reload", async () => {
    open("/account", fake({ signedIn: true, account: company, subscription: { status: "incomplete", current_period_end: null } }));
    expect(await screen.findByText(/payment is being confirmed/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Subscribe/ })).toBeNull();
  });
  it("keeps checking after returning from Stripe until the payment is confirmed", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const f = fake({ signedIn: true, account: company });
    open("/account?billing=done", f);
    expect(await screen.findByText(/confirming your payment/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Subscribe/ })).toBeNull(); // no second checkout while confirming
    const calls = () => f.rpc.mock.calls.filter((c) => c[0] === "my_subscription").length;
    const before = calls();
    await vi.advanceTimersByTimeAsync(3100);
    expect(calls()).toBeGreaterThan(before);
    vi.useRealTimers();
  });
  it("tells the customer when checkout was cancelled", async () => {
    open("/account?billing=cancelled", fake({ signedIn: true, account: company }));
    expect(await screen.findByText(/Checkout was cancelled. You have not been charged./)).toBeTruthy();
  });
  it("shows no billing to a company member who is not the owner", async () => {
    open("/account", fake({ signedIn: true, account: { ...company, role: "member" } }));
    await heading("Account");
    expect(screen.queryByText("Subscription")).toBeNull();
  });
});

describe("company", () => {
  it("is created by a new user, who becomes owner", async () => {
    const { client, user } = open("/", fake({ signedIn: true }));
    await user.type(await screen.findByLabelText(/Company name/), "Dummy Homes");
    await user.click(screen.getByRole("button", { name: "Create company" }));
    expect(await heading("Dashboard")).toBeTruthy();
    expect(screen.getByText("Dummy Homes")).toBeTruthy();
    expect(client.rpc).toHaveBeenCalledWith("create_company", { company_name: "Dummy Homes" });
  });
  it("shows a notice when suspended", async () => {
    open("/", fake({ signedIn: true, account: { ...company, company_status: "suspended" } }));
    expect(await heading("Account suspended")).toBeTruthy();
  });
  it("offers a retry, not company setup, when loading fails", async () => {
    open("/", fake({ signedIn: true, rpcFails: true }));
    expect(await heading("We could not load your account")).toBeTruthy();
  });
});

describe("password reset", () => {
  it("gives the same answer for any address", async () => {
    const { client, user } = open("/forgot-password");
    await user.type(screen.getByLabelText("Email"), "nobody@example.com");
    await user.click(screen.getByRole("button", { name: "Send reset link" }));
    expect((await screen.findByRole("status")).textContent).toContain("If there is an account");
    const args = client.auth.resetPasswordForEmail.mock.calls[0] as unknown as [string, { redirectTo: string }];
    expect(new URL(args[1].redirectTo).pathname).toBe("/app/reset-password");
  });
  it("refuses an expired link", async () => {
    open("/reset-password");
    expect((await screen.findByRole("alert")).textContent).toContain("invalid or has expired");
  });
  it("saves a new password", async () => {
    const { client, user } = open("/reset-password", fake({ signedIn: true }));
    await user.type(screen.getByLabelText(/^New password/), "another-dummy-password");
    await user.type(screen.getByLabelText("Confirm new password"), "another-dummy-password");
    await user.click(screen.getByRole("button", { name: "Save new password" }));
    expect((await screen.findByRole("status")).textContent).toContain("changed");
    expect(client.auth.updateUser).toHaveBeenCalledWith({ password: "another-dummy-password" });
  });
});
