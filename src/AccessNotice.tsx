// Tells the user when the company is read-only. The database enforces it; this only explains it.
import { useCallback } from "react";
import { Link, useLocation } from "react-router";
import { useAuth } from "./auth";
import { useLoad } from "./useLoad";
import { linkClass, Message } from "./ui";

export default function AccessNotice() {
  const { client } = useAuth();
  const { pathname } = useLocation();
  const access = useLoad(useCallback(async () => {
    const { data } = await client.rpc("my_access");
    return (data as { has_access?: boolean; has_subscribed?: boolean }[] | null)?.[0] ?? null;
  }, [client, pathname])); // checked again on each page, so it clears after subscribing

  if (access.data?.has_access !== false) return null;
  return (
    <Message kind="error">
      {access.data.has_subscribed
        ? "Your subscription is not active. Your records are safe and you can still view them. "
        : "Start your 7-day free trial to add records. "}
      <Link className={linkClass} to="/account">Go to Account</Link>.
    </Message>
  );
}
