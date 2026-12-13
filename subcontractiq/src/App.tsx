// Stage 0 placeholder page. No features, no data, no database calls.
// The banner below must stay on every page until a production environment exists.

export default function App() {
  return (
    <div className="min-h-screen bg-white text-slate-900">
      <div
        role="alert"
        className="bg-amber-400 px-4 py-2 text-center text-sm font-semibold text-slate-900"
      >
        Development environment. Dummy data only. Do not upload real documents.
      </div>
      <main className="mx-auto max-w-3xl px-4 py-16">
        <h1 className="text-3xl font-bold">SubContractIQ</h1>
        <p className="mt-4 text-slate-600">
          Stage 0 placeholder. Nothing is built yet.
        </p>
      </main>
    </div>
  );
}
