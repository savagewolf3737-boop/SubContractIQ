import { useCallback, useState } from "react";
import { Link } from "react-router";
import { useAuth } from "../auth";
import { listSubcontractors, matches, setArchived, type Subcontractor } from "../data";
import { useLoad } from "../useLoad";
import { inputClass, linkClass, Message, Page, panel, Pending, primaryLink, smallButton } from "../ui";

export default function Subcontractors() {
  const { client } = useAuth();
  const load = useCallback(() => listSubcontractors(client), [client]);
  const { data, error, reload } = useLoad(load);
  const [search, setSearch] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  async function toggleArchive(s: Subcontractor) {
    setFailure(await setArchived(client, "subcontractors", s.id, !s.archived_at));
    await reload();
  }

  const shown = data?.filter(
    (s) => Boolean(s.archived_at) === showArchived && matches(search, s.name, s.trade, s.contact_name, s.email),
  );

  return (
    <Page title="Subcontractors" action={<Link className={primaryLink} to="/subcontractors/new">Add subcontractor</Link>}>
      <div className="mb-4 flex flex-wrap items-end gap-4">
        <label className="min-w-56 flex-1 text-sm font-medium">
          Search
          <input type="search" className={inputClass} value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <label className="flex items-center gap-2 py-2 text-sm">
          <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
          Show archived
        </label>
      </div>
      {failure && <Message kind="error">{failure}</Message>}
      {!shown ? (
        <Pending error={error} retry={reload} />
      ) : shown.length === 0 ? (
        <p className={`${panel} p-4 text-sm`}>No subcontractors to show.</p>
      ) : (
        <ul className={`${panel} divide-y divide-slate-100`}>
          {shown.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-3 py-3">
              <div>
                <Link className={linkClass} to={`/subcontractors/${s.id}`}>{s.name}</Link>
                <p className="text-sm text-slate-500">
                  {[s.trade, s.contact_name, s.email, s.phone].filter(Boolean).join(" · ")}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <Link className={`${linkClass} text-sm`} to={`/documents?sub=${s.id}`}>Documents</Link>
                <button
                  type="button"
                  className={smallButton}
                  aria-label={`${s.archived_at ? "Restore" : "Archive"} ${s.name}`}
                  onClick={() => void toggleArchive(s)}
                >
                  {s.archived_at ? "Restore" : "Archive"}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
