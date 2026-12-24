import { Link } from "react-router";
import { useAuth } from "../auth";
import { isSignupOpen } from "../env";
import { Button, Card, Field, linkClass, Message } from "../ui";
import { useSubmit } from "../useSubmit";

export default function Login() {
  const { client } = useAuth();
  const { busy, error, onSubmit } = useSubmit(async ({ email, password }) => {
    const { error } = await client.auth.signInWithPassword({ email, password });
    return error?.message;
  });

  return (
    <Card title="Log in">
      <form onSubmit={onSubmit}>
        {error && <Message kind="error">{error}</Message>}
        <Field label="Email" name="email" type="email" autoComplete="email" />
        <Field label="Password" name="password" type="password" autoComplete="current-password" />
        <Button disabled={busy}>Log in</Button>
      </form>
      <p className="mt-4 text-sm">
        <Link className={linkClass} to="/forgot-password">Forgot your password?</Link>
      </p>
      {isSignupOpen() ? (
        <p className="mt-2 text-sm">
          New here? <Link className={linkClass} to="/register">Create an account</Link>
        </p>
      ) : (
        <p className="mt-2 text-sm">
          Access is by invitation. <a className={linkClass} href="/#contact">Request access</a>
        </p>
      )}
    </Card>
  );
}
