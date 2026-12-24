import { NavLink, Outlet } from "react-router";
import AccessNotice from "./AccessNotice";
import { useAuth, type Account } from "./auth";

const NAV = [
  ["/", "Dashboard"],
  ["/subcontractors", "Subcontractors"],
  ["/documents", "Documents"],
  ["/account", "Account"],
] as const;

export default function Layout({ account }: { account: Account }) {
  const { client } = useAuth();
  return (
    <div className="md:flex">
      <header className="border-b border-slate-200 bg-slate-900 text-white md:min-h-screen md:w-56 md:shrink-0 md:border-b-0">
        <div className="px-4 py-3">
          <p className="font-bold">SubContractIQ</p>
          <p className="truncate text-sm text-slate-300">{account.company_name}</p>
        </div>
        <nav aria-label="Main" className="flex flex-wrap gap-1 px-2 pb-2 md:flex-col">
          {NAV.map(([to, label]) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              className={({ isActive }) =>
                `rounded px-3 py-2 text-sm font-medium ${isActive ? "bg-blue-700" : "hover:bg-slate-700"}`
              }
            >
              {label}
            </NavLink>
          ))}
          <button
            type="button"
            className="rounded px-3 py-2 text-left text-sm font-medium text-slate-300 hover:bg-slate-700"
            onClick={() => void client.auth.signOut()}
          >
            Log out
          </button>
        </nav>
      </header>
      <main className="min-w-0 flex-1 px-4 py-6 md:px-8">
        <div className="mx-auto max-w-5xl">
          <AccessNotice />
          <Outlet context={account} />
          <footer className="mt-10 flex flex-wrap gap-x-5 gap-y-1 border-t border-slate-200 pt-4 text-sm text-slate-600">
            <a className="underline" href="/terms/">Terms and Conditions</a>
            <a className="underline" href="/privacy/">Privacy Policy</a>
            <a className="underline" href="/#contact">Contact</a>
          </footer>
        </div>
      </main>
    </div>
  );
}
