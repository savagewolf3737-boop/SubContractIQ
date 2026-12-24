import { useState } from "react";
import { Link } from "react-router";
import { useAuth } from "../auth";
import { Button, Card, Field, linkClass, Message, MIN_PASSWORD } from "../ui";
import { useSubmit } from "../useSubmit";

// The emailed link signs the user in briefly; this page then sets the new password.
export default function ResetPassword() {
  const { client, session, passwordChosen } = useAuth();
  const [done, setDone] = useState(false);
  const { busy, error, onSubmit } = useSubmit(async ({ password, confirm }) => {
    if (password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters for your password.`;
    if (password !== confirm) return "The two passwords do not match.";
    const { error } = await client.auth.updateUser({ password });
    if (error) return error.message;
    passwordChosen();
    setDone(true);
  });

  if (session === undefined) return <Card title="Choose a new password">Checking your link…</Card>;

  return (
    <Card title="Choose a new password">
      {done ? (
        <>
          <Message kind="info">Your password has been changed.</Message>
          <Link className={linkClass} to="/">Continue</Link>
        </>
      ) : session === null ? (
        <>
          <Message kind="error">This reset link is invalid or has expired.</Message>
          <Link className={linkClass} to="/forgot-password">Request a new link</Link>
        </>
      ) : (
        <form onSubmit={onSubmit}>
          {error && <Message kind="error">{error}</Message>}
          <Field label={`New password (at least ${MIN_PASSWORD} characters)`} name="password" type="password" autoComplete="new-password" />
          <Field label="Confirm new password" name="confirm" type="password" autoComplete="new-password" />
          <Button disabled={busy}>Save new password</Button>
        </form>
      )}
    </Card>
  );
}
