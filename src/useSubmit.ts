import { useState, type FormEvent } from "react";

const FALLBACK = "Something went wrong. Check your connection and try again.";

/** Runs a form action once at a time and keeps any error message to show. */
export function useSubmit(action: (form: Record<string, string>) => Promise<string | null | void>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    setBusy(true);
    setError(null);
    try {
      setError((await action(form)) || null);
    } catch {
      setError(FALLBACK);
    } finally {
      setBusy(false);
    }
  }

  return { busy, error, onSubmit };
}
