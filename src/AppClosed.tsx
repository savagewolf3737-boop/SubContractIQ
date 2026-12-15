// Shown instead of the app on a public deployment that has not opted in
// (see isAppOpen in env.ts). It never creates a Supabase client.
export default function AppClosed() {
  return (
    <main className="mx-auto max-w-lg px-4 py-20 text-slate-900">
      <p className="mb-2 text-sm font-semibold text-blue-800">SubContractIQ</p>
      <div className="rounded-lg border border-slate-200 bg-white p-6">
        <h1 className="mb-3 text-2xl font-bold">Not open yet</h1>
        <p className="text-slate-700">
          SubContractIQ is not open to customers yet, so accounts cannot be created or used.
        </p>
        <p className="mt-4">
          <a className="text-blue-800 underline" href="/">Back to the website</a>
        </p>
      </div>
    </main>
  );
}
