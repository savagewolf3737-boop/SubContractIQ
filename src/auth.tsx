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

type Auth = {
  client: SupabaseClient;
  session: Session | null | undefined; // undefined while still checking
  account: AccountState;
  reloadAccount: () => Promise<void>;
};

const AuthContext = createContext<Auth | null>(null);

export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error("useAuth must be used inside AuthProvider");
  return auth;
}

export function AuthProvider({ client, children }: { client: SupabaseClient; children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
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
    <AuthContext.Provider value={{ client, session, account, reloadAccount }}>{children}</AuthContext.Provider>
  );
}
