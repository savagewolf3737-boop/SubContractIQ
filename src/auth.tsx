// Who is signed in, and which company they belong to. This only decides what to
// show: access to data is enforced by Row Level Security in the database.
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

export type Account = {
  company_id: string;
  company_name: string;
  company_status: "active" | "suspended";
  role: "owner" | "member";
};

type AccountState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; account: Account | null };

/**
 * An invitation or password-recovery link arrives as a web address ending "#...&type=invite".
 * Someone who arrives that way has no password yet (or has forgotten it), so they must choose one first.
 * Read once, as early as possible, because Supabase removes the fragment after it has used it.
 */
export function needsPasswordFromHash(hash: string): boolean {
  const type = new URLSearchParams(hash.replace(/^#/, "")).get("type");
  return type === "invite" || type === "recovery";
}
const ARRIVAL_HASH = typeof window === "undefined" ? "" : window.location.hash;

type Auth = {
  client: SupabaseClient;
  session: Session | null | undefined; // undefined while still checking
  account: AccountState;
  reloadAccount: () => Promise<void>;
  needsPassword: boolean;
  passwordChosen: () => void;
};

const AuthContext = createContext<Auth | null>(null);

export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("useAuth must be used inside AuthProvider");
  return auth;
}

export function AuthProvider({
  client,
  children,
  arrivalHash = ARRIVAL_HASH,
}: {
  client: SupabaseClient;
  children: ReactNode;
  arrivalHash?: string;
}) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [needsPassword, setNeedsPassword] = useState(() => needsPasswordFromHash(arrivalHash));
  const passwordChosen = useCallback(() => setNeedsPassword(false), []);
  const [loaded, setLoaded] = useState<{ userId: string; state: AccountState } | null>(null);
  const userId = session?.user.id;

  useEffect(() => {
    const { data } = client.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, [client]);

  const reloadAccount = useCallback(async () => {
    if (!userId) return;
    const { data, error } = await client.rpc("my_account");
    const state: AccountState = error
      ? { status: "error" }
      : { status: "ready", account: (data as Account[])[0] ?? null };
    setLoaded({ userId, state });
  }, [client, userId]);

  useEffect(() => {
    void reloadAccount();
  }, [reloadAccount]);

  // Never show one user's company to the next person who signs in.
  const account: AccountState = loaded && loaded.userId === userId ? loaded.state : { status: "loading" };

  return (
    <AuthContext.Provider value={{ client, session, account, reloadAccount, needsPassword, passwordChosen }}>
      {children}
    </AuthContext.Provider>
  );
}
