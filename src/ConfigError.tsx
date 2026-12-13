// Shown instead of the app when required configuration is missing.
// It lists variable names only. It never shows any value.

type Props = { missing: readonly string[] };

export default function ConfigError({ missing }: Props) {
  return (
    <div className="min-h-screen bg-white text-slate-900">
      <div
        role="alert"
        className="bg-red-700 px-4 py-2 text-center text-sm font-semibold text-white"
      >
        Configuration error: the app cannot start.
      </div>
      <main className="mx-auto max-w-3xl px-4 py-16">
        <h1 className="text-2xl font-bold">Missing configuration</h1>
        <p className="mt-4 text-slate-700">
          These required settings are missing, empty or unsafe:
        </p>
        <ul className="mt-2 list-disc pl-6 font-mono text-sm">
          {missing.map((name) => (
            <li key={name}>{name}</li>
          ))}
        </ul>
        <p className="mt-4 text-slate-700">
          Local: copy <span className="font-mono">.env.example</span> to{" "}
          <span className="font-mono">.env.local</span>, fill in the development
          project URL and anon key, then restart. Cloudflare: add both variables
          in the project settings and redeploy. Never use the service-role key
          here.
        </p>
      </main>
    </div>
  );
}
