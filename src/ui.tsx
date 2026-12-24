import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";
import { showDevBanner } from "./env";

export function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {showDevBanner() && (
        <div role="note" className="bg-amber-400 px-4 py-2 text-center text-sm font-semibold">
          Development environment. Dummy data only. Do not upload real documents.
        </div>
      )}
      {children}
    </div>
  );
}

export function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-md px-4 py-10">
      <p className="mb-2 text-sm font-semibold text-blue-800">SubContractIQ</p>
      <div className="rounded-lg border border-slate-200 bg-white p-6">
        <h1 className="mb-4 text-2xl font-bold">{title}</h1>
        {children}
      </div>
    </main>
  );
}

export function Field({ label, ...input }: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="mb-4 block text-sm font-medium">
      {label}
      <input className="mt-1 block w-full rounded border border-slate-300 px-3 py-2 text-base" required {...input} />
    </label>
  );
}

export function Button({ children, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className="w-full rounded bg-blue-800 px-4 py-2 font-semibold text-white hover:bg-blue-900 disabled:opacity-60"
      {...props}
    >
      {children}
    </button>
  );
}

export function Message({ kind, children }: { kind: "error" | "info"; children: ReactNode }) {
  const style = kind === "error" ? "bg-red-50 text-red-800" : "bg-blue-50 text-blue-900";
  return (
    <p role={kind === "error" ? "alert" : "status"} className={`mb-4 rounded px-3 py-2 text-sm ${style}`}>
      {children}
    </p>
  );
}

export const MIN_PASSWORD = 12;
export const linkClass = "text-blue-800 underline";

export const inputClass = "mt-1 block w-full rounded border border-slate-300 bg-white px-3 py-2 text-base";
export const smallButton = "rounded border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-100";
export const primaryLink = "inline-block rounded bg-blue-800 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900";
export const panel = "rounded-lg border border-slate-200 bg-white";

export function Page({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{title}</h1>
        {action}
      </div>
      {children}
    </>
  );
}

/** Shows a loading line, or the error with a retry button, until data arrives. */
export function Pending({ error, retry }: { error?: string; retry: () => void }) {
  if (!error) return <p role="status">Loading…</p>;
  return (
    <div>
      <Message kind="error">{error}</Message>
      <button type="button" className={smallButton} onClick={retry}>Try again</button>
    </div>
  );
}
