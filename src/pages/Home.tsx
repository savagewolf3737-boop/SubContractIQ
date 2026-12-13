// Entry to the signed-in area: company setup, suspended notice, or the app itself.
import { useAuth } from "../auth";
import Layout from "../Layout";
import { Button, Card, Field, linkClass, Message } from "../ui";
import { useSubmit } from "../useSubmit";

function SignOut() {
  const { client } = useAuth();
  return (
    <button type="button" className={`mt-6 text-sm ${linkClass}`} onClick={() => void client.auth.signOut()}>
      Log out
    </button>
  );
}

function CompanySetup() {
  const { client, reloadAccount } = useAuth();
  const { busy, error, onSubmit } = useSubmit(async ({ company }) => {
    if (company.trim().length < 2) return "Enter your company name.";
    const { error } = await client.rpc("create_company", { company_name: company });
    if (error) return error.message;
    await reloadAccount();
  });

  return (
    <Card title="Set up your company">
      <form onSubmit={onSubmit}>
        {error && <Message kind="error">{error}</Message>}
        <Field label="Company name (use an invented one)" name="company" maxLength={120} />
        <Button disabled={busy}>Create company</Button>
      </form>
      <SignOut />
    </Card>
  );
}

export default function Home() {
  const { account, reloadAccount } = useAuth();

  if (account.status === "loading") return <Card title="Loading">Loading your account…</Card>;
  if (account.status === "error") {
    return (
      <Card title="We could not load your account">
        <Message kind="error">Check your connection. The database may also not be set up yet.</Message>
        <Button onClick={() => void reloadAccount()}>Try again</Button>
        <SignOut />
      </Card>
    );
  }
  if (!account.account) return <CompanySetup />;

  const { company_name, company_status } = account.account;
  if (company_status === "suspended") {
    return (
      <Card title="Account suspended">
        <p>Access to {company_name} is currently suspended.</p>
        <SignOut />
      </Card>
    );
  }

  return <Layout account={account.account} />;
}
