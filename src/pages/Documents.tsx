import { useCallback, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useAuth } from "../auth";
import {
  CATEGORIES, listDocuments, listSubcontractors, matches, setArchived, STATUSES, type DocumentRecord,
} from "../data";
import DocumentTable from "../DocumentTable";
import { useLoad } from "../useLoad";
import { inputClass, Message, Page, panel, Pending, primaryLink, smallButton } from "../ui";

export default function Documents() {
  const { client } = useAuth();
  const load = useCallback(async () => {
    const [subcontractors, documents] = await Promise.all([listSubcontractors(client), listDocuments(client)]);
    return { subcontractors, documents };
  }, [client]);
  const { data, error, reload } = useLoad(load);
  const [failure, setFailure] = useState<string | null>(null);

  // Filters live in the address, so dashboard links and the back button work.
  const [params, setParams] = useSearchParams();
  const get = (key: string) => params.get(key) ?? "";
  const set = (key: string, value: string) =>
    setParams((p) => {
      if (value) p.set(key, value);
      else p.delete(key);
      return p;
    }, { replace: true });
  const archivedView = get("archived") === "1";

  async function toggleArchive(d: DocumentRecord) {
    setFailure(await setArchived(client, "documents", d.id, !d.archived_at));
    await reload();
  }

  const shown = data?.documents.filter((d) =>
    // The archived view holds archived documents and those of archived subcontractors.
    (Boolean(d.archived_at) || d.subcontractor_archived) === archivedView &&
    (!get("status") || d.status === get("status")) &&
    (!get("category") || d.category === get("category")) &&
    (!get("sub") || d.subcontractor_id === get("sub")) &&
    matches(get("q"), d.title, d.reference, d.subcontractor_name),
  );

  const select = (label: string, key: string, options: [string, string][]) => (
    <label className="text-sm font-medium">
      {label}
      <select className={inputClass} value={get(key)} onChange={(e) => set(key, e.target.value)}>
        <option value="">All</option>
        {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </label>
  );

  const addLink = get("sub") ? `/documents/new?sub=${get("sub")}` : "/documents/new";

  return (
    <Page title="Documents" action={<Link className={primaryLink} to={addLink}>Add document record</Link>}>
      <p className="mb-4 text-sm text-slate-600">Records only. File uploads are switched off.</p>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-sm font-medium">
          Search
          <input type="search" className={inputClass} value={get("q")} onChange={(e) => set("q", e.target.value)} />
        </label>
        {select("Status", "status", Object.entries(STATUSES))}
        {select("Category", "category", Object.entries(CATEGORIES))}
        {select("Subcontractor", "sub", data?.subcontractors.map((s) => [s.id, s.name]) ?? [])}
      </div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={archivedView} onChange={(e) => set("archived", e.target.checked ? "1" : "")} />
          Show archived
        </label>
        {params.size > 0 && (
          <button type="button" className={smallButton} onClick={() => setParams({}, { replace: true })}>
            Clear filters
          </button>
        )}
      </div>
      {failure && <Message kind="error">{failure}</Message>}
      {!shown ? (
        <Pending error={error} retry={reload} />
      ) : shown.length === 0 ? (
        <p className={`${panel} p-4 text-sm`}>No documents to show.</p>
      ) : (
        <DocumentTable
          documents={shown}
          actions={(d) =>
            d.subcontractor_archived && !d.archived_at ? (
              <span className="text-slate-500">Subcontractor archived</span>
            ) : (
              <button
                type="button"
                className={smallButton}
                aria-label={`${d.archived_at ? "Restore" : "Archive"} ${d.title}`}
                onClick={() => void toggleArchive(d)}
              >
                {d.archived_at ? "Restore" : "Archive"}
              </button>
            )
          }
        />
      )}
    </Page>
  );
}
