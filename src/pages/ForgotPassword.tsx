import { useState } from "react";
import { Link } from "react-router";
import { useAuth } from "../auth";
import { APP_BASE } from "../paths";
import { Button, Card, Field, linkClass, Message } from "../ui";
import { useSubmit } from "../useSubmit";

export default function ForgotPassword() {
  const { client } = useAuth();
  const [sent, setSent] = useState(false);
  const { busy, error, onSubmit } = useSubmit(async ({ email }) => {
    const { error } = await client.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}${APP_BASE}/reset-password`,
    });
    if (error) return error.message;
    setSent(true);
  });

  return (
    <Card title="Reset your password">
      {sent ? (
        // Same wording whether or not the address has an account.
        <Message kind="info">If there is an account for that address, we have sent it a reset link.</Message>
      ) : (
        <form onSubmit={onSubmit}>
          {error && <Message kind="error">{error}</Message>}
          <Field label="Email" name="email" type="email" autoComplete="email" />
          <Button disabled={busy}>Send reset link</Button>
        </form>
      )}
      <p className="mt-4 text-sm">
        <Link className={linkClass} to="/login">Back to log in</Link>
      </p>
    </Card>
  );
}
