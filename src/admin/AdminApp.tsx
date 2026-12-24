// Private admin panel. It holds no power of its own: every read and write is a database function
// that refuses anyone who is not a registered administrator on a multi-factor session.
import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { describeError } from "./describeError";
import { useSubmit } from "../useSubmit";
import { Button, Card, Field, Message, Page, Pending, smallButton, panel } from "../ui";
import { useLoad } from "../useLoad";

/** A different name every time, so two set-ups can never collide on the name. */
function uniqueName(): string {
  const id = globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);
  return `Authenticator ${id.slice(0, 8)}`;
}

type Stage = "loading" | "signin" | "enrol" | "verify" | "panel";
type Company = {
  id: string; name: string; owner_email: string | null; status: string; created_at: string;
  subcontractors: number; documents: number; last_activity: string | null; subscription_status: string | null;
};
type Overview = {
  companies_active: number; companies_suspended: number; subcontractors: number; documents: number; signups_last_7_days: number;
};

export default function AdminApp({ client }: { client: SupabaseClient }) {
  const [stage, setStage] = useState<Stage>("loading");

  const decide = useCallback(async () => {
    const { data: s } = await client.auth.getSession();
    if (!s.session) return setStage("signin");
    const { data } = await client.auth.mfa.getAuthenticatorAssuranceLevel();
    if (data?.currentLevel === "aal2") return setStage("panel");
    setStage(data?.nextLevel === "aal2" ? "verify" : "enrol");
  }, [client]);

  useEffect(() => {
    void decide();
  }, [decide]);

  const signOut = async () => {
    await client.auth.signOut();
    setStage("signin");
  };

  if (stage === "loading") return <Card title="Admin">Please wait…</Card>;
  if (stage === "signin") return <SignIn client={client} done={decide} />;
  if (stage === "enrol") return <Enrol client={client} done={decide} signOut={signOut} />;
  if (stage === "verify") return <Verify client={client} done={decide} signOut={signOut} />;
  return <Panel client={client} signOut={signOut} />;
}

function SignIn({ client, done }: { client: SupabaseClient; done: () => Promise<void> }) {
  const { busy, error, onSubmit } = useSubmit(async (f) => {
    const { error } = await client.auth.signInWithPassword({ email: f.email, password: f.password });
    if (error) return `Sign-in failed: ${describeError(error)}`;
    await done();
  });
  return (
    <Card title="Admin sign in">
      <form onSubmit={onSubmit}>
        {error && <Message kind="error">{error}</Message>}
        <Field label="Email" name="email" type="email" autoComplete="username" required />
        <Field label="Password" name="password" type="password" autoComplete="current-password" required />
        <Button disabled={busy}>Sign in</Button>
      </form>
    </Card>
  );
}

function Enrol({ client, done, signOut }: { client: SupabaseClient; done: () => Promise<void>; signOut: () => void }) {
  const [factor, setFactor] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  // Enrolment is started once per visit to this screen. React's development double-run (StrictMode)
  // keeps refs, so this stops it sending two requests at once.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      // listFactors only ever returns the signed-in user's own factors.
      const listed = await client.auth.mfa.listFactors();
      if (listed.error) return setFailed(`Could not check your existing factors: ${describeError(listed.error)}`);
      const all = listed.data?.all ?? [];
      // A verified factor means set-up is already done: never replace it, never remove it.
      if (all.some((f) => f.factor_type === "totp" && f.status === "verified")) {
        return setFailed("An authenticator is already set up for this account. Sign out and sign in again to enter your code.");
      }
      // Leftovers from an abandoned set-up (unverified authenticator apps only) grant nothing; clear them.
      for (const stale of all.filter((f) => f.factor_type === "totp" && f.status === "unverified")) {
        const removed = await client.auth.mfa.unenroll({ factorId: stale.id });
        if (removed.error) return setFailed(`Could not clear an unfinished set-up: ${describeError(removed.error)}`);
      }
      const { data, error } = await client.auth.mfa.enroll({ factorType: "totp", friendlyName: uniqueName() });
      if (error || !data) return setFailed(`Could not start set-up: ${describeError(error)}`);
      setFactor({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
    })();
  }, [client]);
  const { busy, error, onSubmit } = useSubmit(async (f) => {
    if (!factor) return;
    const ch = await client.auth.mfa.challenge({ factorId: factor.id });
    if (ch.error) return `Could not check the code: ${describeError(ch.error)}`;
    const v = await client.auth.mfa.verify({ factorId: factor.id, challengeId: ch.data.id, code: f.code.trim() });
    if (v.error) return `That code was not accepted: ${describeError(v.error)}`;
    await done();
  });
  return (
    <Card title="Set up two-step sign-in">
      <p className="mb-3 text-sm">Scan this with an authenticator app, then enter the 6-digit code. Keep a second device or recovery codes for this app.</p>
      {failed && <Message kind="error">{failed}</Message>}
      {factor && (
        <>
          <img src={factor.qr} alt="QR code for your authenticator app" className="mb-2 h-40 w-40" />
          <p className="mb-3 break-all text-xs">Or enter this key: <code>{factor.secret}</code></p>
          <form onSubmit={onSubmit}>
            {error && <Message kind="error">{error}</Message>}
            <Field label="6-digit code" name="code" inputMode="numeric" autoComplete="one-time-code" required />
            <Button disabled={busy}>Confirm</Button>
          </form>
        </>
      )}
      <button type="button" className={`${smallButton} mt-4`} onClick={signOut}>Sign out</button>
    </Card>
  );
}

function Verify({ client, done, signOut }: { client: SupabaseClient; done: () => Promise<void>; signOut: () => void }) {
  const { busy, error, onSubmit } = useSubmit(async (f) => {
    const { data: factors } = await client.auth.mfa.listFactors();
    const factor = factors?.totp?.[0];
    if (!factor) return "No authenticator is set up for this account.";
    const ch = await client.auth.mfa.challenge({ factorId: factor.id });
    if (ch.error) return `Could not check the code: ${describeError(ch.error)}`;
    const v = await client.auth.mfa.verify({ factorId: factor.id, challengeId: ch.data.id, code: f.code.trim() });
    if (v.error) return `That code was not accepted: ${describeError(v.error)}`;
    await done();
  });
  return (
    <Card title="Enter your code">
      <form onSubmit={onSubmit}>
        {error && <Message kind="error">{error}</Message>}
        <Field label="6-digit code" name="code" inputMode="numeric" autoComplete="one-time-code" required />
        <Button disabled={busy}>Continue</Button>
      </form>
      <button type="button" className={`${smallButton} mt-4`} onClick={signOut}>Sign out</button>
    </Card>
  );
}

function Panel({ client, signOut }: { client: SupabaseClient; signOut: () => void }) {
  const overview = useLoad(useCallback(async () => {
    const { data, error } = await client.rpc("admin_overview");
    if (error) throw new Error(error.message);
    return (data as Overview[])[0];
  }, [client]));
  const companies = useLoad(useCallback(async () => {
    const { data, error } = await client.rpc("admin_companies");
    if (error) throw new Error(error.message);
    return data as Company[];
  }, [client]));
  const [notice, setNotice] = useState<string | null>(null);

  async function change(company: Company) {
    const next = company.status === "active" ? "suspended" : "active";
    const reason = window.prompt(
      `${next === "suspended" ? "Suspend" : "Reactivate"} "${company.name}"?\nWrite the reason (at least 10 characters). It is recorded.`,
    );
    if (reason === null) return;
    const { error } = await client.rpc("admin_set_company_status", {
      target_company: company.id, new_status: next, reason,
    });
    setNotice(error ? `Not changed: ${error.message}` : `${company.name} is now ${next}.`);
    if (!error) { overview.reload(); companies.reload(); }
  }

  const failure = overview.error ?? companies.error;
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8">
      <Page title="Admin" action={<button type="button" className={smallButton} onClick={signOut}>Sign out</button>}>
        {notice && <Message kind="info">{notice}</Message>}
        {failure ? (
          <Message kind="error">{failure === "Not permitted" ? "Not permitted." : failure}</Message>
        ) : !overview.data || !companies.data ? (
          <Pending retry={() => { overview.reload(); companies.reload(); }} />
        ) : (
          <>
            <dl className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
              {([
                ["Active companies", overview.data.companies_active],
                ["Suspended", overview.data.companies_suspended],
                ["Subcontractors", overview.data.subcontractors],
                ["Documents", overview.data.documents],
                ["Sign-ups, 7 days", overview.data.signups_last_7_days],
              ] as const).map(([label, n]) => (
                <div key={label} className={`${panel} p-3`}><dt className="text-xs text-slate-600">{label}</dt><dd className="text-2xl font-bold">{n}</dd></div>
              ))}
            </dl>
            <div className={`${panel} overflow-x-auto`}>
              <table className="w-full text-left text-sm">
                <thead><tr className="border-b border-slate-200"><th className="p-2">Company</th><th className="p-2">Owner</th><th className="p-2">Status</th><th className="p-2">Billing</th><th className="p-2">Subs</th><th className="p-2">Docs</th><th className="p-2">Last activity</th><th className="p-2"><span className="sr-only">Action</span></th></tr></thead>
                <tbody>
                  {companies.data.map((c) => (
                    <tr key={c.id} className="border-b border-slate-100">
                      <td className="p-2">{c.name}</td>
                      <td className="p-2">{c.owner_email}</td>
                      <td className="p-2">{c.status}</td>
                      <td className="p-2">{c.subscription_status ?? "none"}</td>
                      <td className="p-2">{c.subcontractors}</td>
                      <td className="p-2">{c.documents}</td>
                      <td className="p-2">{c.last_activity ? new Date(c.last_activity).toLocaleDateString("en-GB") : "—"}</td>
                      <td className="p-2"><button type="button" className={smallButton} onClick={() => void change(c)}>{c.status === "active" ? "Suspend" : "Reactivate"}</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Page>
    </main>
  );
}
