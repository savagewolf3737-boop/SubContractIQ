import { useCallback } from "react";
import { Link } from "react-router";
import { useAuth } from "../auth";
import { listDocuments, listSubcontractors, type Status } from "../data";
import DocumentTable from "../DocumentTable";
import { useLoad } from "../useLoad";
import { linkClass, Page, panel, Pending, primaryLink } from "../ui";

export default function Dashboard() {
  const { client } = useAuth();
  const load = useCallback(async () => {
    const [subcontractors, documents] = await Promise.all([listSubcontractors(client), listDocuments(client)]);
    return { subcontractors, documents };
  }, [client]);
  const { data, error, reload } = useLoad(load);

  if (!data) return <Page title="Dashboard"><Pending error={error} retry={reload} /></Page>;

  // Archived records, and documents of archived subcontractors, are not counted.
  const subcontractors = data.subcontractors.filter((s) => !s.archived_at);
  const documents = data.documents.filter((d) => !d.archived_at && !d.subcontractor_archived);
  const count = (status: Status) => documents.filter((d) => d.status === status).length;
  const attention = documents.filter((d) => d.status === "expired" || d.status === "expiring");

  const cards = [
    ["Subcontractors", subcontractors.length, "/subcontractors"],
    ["Documents", documents.length, "/documents"],
    ["Valid", count("valid"), "/documents?status=valid"],
    ["Expiring", count("expiring"), "/documents?status=expiring"],
    ["Expired", count("expired"), "/documents?status=expired"],
    ["No expiry date", count("no_expiry"), "/documents?status=no_expiry"],
  ] as const;

  return (
    <Page title="Dashboard">
      <ul className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {cards.map(([label, value, to]) => (
          <li key={label}>
            <Link to={to} aria-label={`${label}: ${value}`} className={`${panel} block h-full p-3 hover:border-blue-600`}>
              <span className="block text-2xl font-bold">{value}</span>
              <span className="text-sm text-slate-600">{label}</span>
            </Link>
          </li>
        ))}
      </ul>

      {subcontractors.length === 0 ? (
        <div className={`${panel} p-6`}>
          <p className="mb-3">Start by adding your first subcontractor.</p>
          <Link className={primaryLink} to="/subcontractors/new">Add subcontractor</Link>
        </div>
      ) : (
        <>
          <h2 className="mb-2 text-lg font-semibold">Needs attention</h2>
          {attention.length === 0 ? (
            <p className={`${panel} p-4 text-sm`}>No recorded documents are expired or expiring in the next 30 days.</p>
          ) : (
            <DocumentTable documents={attention} />
          )}
          <p className="mt-3 text-sm">
            <Link className={linkClass} to="/documents">See all documents</Link>
          </p>
        </>
      )}
      <p className="mt-6 text-xs text-slate-500">
        Based only on the dates your company has entered. SubContractIQ does not verify documents or certify compliance.
      </p>
    </Page>
  );
}
