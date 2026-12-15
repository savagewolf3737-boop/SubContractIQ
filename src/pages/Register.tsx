import { useState } from "react";
import { Link } from "react-router";
import { useAuth } from "../auth";
import { APP_BASE } from "../paths";
import { Button, Card, Field, linkClass, Message, MIN_PASSWORD } from "../ui";
import { useSubmit } from "../useSubmit";

export default function Register() {
  const { client } = useAuth();
  const [sent, setSent] = useState(false);
  const { busy, error, onSubmit } = useSubmit(async ({ email, password, confirm }) => {
    if (password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters for your password.`;
    if (password !== confirm) return "The two passwords do not match.";
    const { error } = await client.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: `${window.location.origin}${APP_BASE}/` },
    });
    if (error) return error.message;
    setSent(true);
  });

  return (
    <Card title="Create an account">
      {sent ? (
        <Message kind="info">Check your email and follow the link to confirm your address, then log in.</Message>
      ) : (
        <form onSubmit={onSubmit}>
          {error && <Message kind="error">{error}</Message>}
          <Field label="Email" name="email" type="email" autoComplete="email" />
          <Field label={`Password (at least ${MIN_PASSWORD} characters)`} name="password" type="password" autoComplete="new-password" />
          <Field label="Confirm password" name="confirm" type="password" autoComplete="new-password" />
          <Button disabled={busy}>Create account</Button>
        </form>
      )}
      <p className="mt-4 text-sm">
        <Link className={linkClass} to="/login">Back to log in</Link>
      </p>
    </Card>
  );
}
