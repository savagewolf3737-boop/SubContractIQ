import type { ReactNode } from "react";
import { Link } from "react-router";
import { CATEGORIES, formatDate, STATUSES, type DocumentRecord } from "./data";
import { linkClass, panel } from "./ui";

const BADGE = {
  expired: "bg-red-100 text-red-800",
  expiring: "bg-amber-100 text-amber-900",
  valid: "bg-green-100 text-green-800",
  no_expiry: "bg-slate-100 text-slate-700",
};

export default function DocumentTable({
  documents,
  actions,
}: {
  documents: DocumentRecord[];
  actions?: (d: DocumentRecord) => ReactNode;
}) {
  return (
    <div className={`${panel} overflow-x-auto`}>
      {/* On narrow screens each row stacks, so no column is cut off. */}
      <table className="w-full text-left text-sm max-sm:block">
        <thead className="border-b border-slate-200 text-slate-600 max-sm:hidden">
          <tr>
            {["Document", "Subcontractor", "Issued", "Expires", "Status"].map((h) => (
              <th key={h} className="px-3 py-2 font-medium">{h}</th>
            ))}
            {actions && <th className="px-3 py-2"><span className="sr-only">Actions</span></th>}
          </tr>
        </thead>
        <tbody className="max-sm:block">
          {documents.map((d) => (
            <tr key={d.id} className="border-b border-slate-100 last:border-0 max-sm:block max-sm:py-2">
              <td className="px-3 py-2 max-sm:block max-sm:py-1">
                <Link className={linkClass} to={`/documents/${d.id}`}>{d.title}</Link>
                <span className="block text-slate-500">{CATEGORIES[d.category]}</span>
              </td>
              <td className="px-3 py-2 max-sm:block max-sm:py-1">{d.subcontractor_name}</td>
              <td className="px-3 py-2 whitespace-nowrap max-sm:block max-sm:py-1">
                <span className="text-slate-500 sm:hidden">Issued: </span>
                {formatDate(d.issue_date)}
              </td>
              <td className="px-3 py-2 whitespace-nowrap max-sm:block max-sm:py-1">
                <span className="text-slate-500 sm:hidden">Expires: </span>
                {formatDate(d.expiry_date)}
              </td>
              <td className="px-3 py-2 max-sm:block max-sm:py-1">
                <span className={`inline-block rounded px-2 py-1 text-xs font-semibold ${BADGE[d.status]}`}>
                  {d.archived_at ? "Archived" : STATUSES[d.status]}
                </span>
              </td>
              {actions && <td className="px-3 py-2 text-right max-sm:block max-sm:py-1 max-sm:text-left">{actions(d)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
