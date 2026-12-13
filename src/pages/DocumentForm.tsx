import { useCallback } from "react";
import { Link, useNavigate, useOutletContext, useParams, useSearchParams } from "react-router";
import { useAuth, type Account } from "../auth";
import { CATEGORIES, clean, listDocuments, listSubcontractors, saveRecord } from "../data";
import { useLoad } from "../useLoad";
import { useSubmit } from "../useSubmit";
import { Button, Field, inputClass, linkClass, Message, Page, panel, Pending, primaryLink } from "../ui";

export default function DocumentForm() {
  const { client } = useAuth();
  const { id } = useParams();
  const [params] = useSearchParams();
  const { company_id } = useOutletContext<Account>();
  const navigate = useNavigate();

  const load = useCallback(async () => {
    const [subcontractors, documents] = await Promise.all([
      listSubcontractors(client),
      id ? listDocuments(client) : [],
    ]);
    return { subcontractors, existing: documents.find((d) => d.id === id) };
  }, [client, id]);
  const { data, error: loadError, reload } = useLoad(load);

  const { busy, error, onSubmit } = useSubmit(async (form) => {
    if (!form.title.trim()) return "Enter a title.";
    if (form.issue_date && form.expiry_date && form.expiry_date < form.issue_date) {
      return "The expiry date cannot be before the issue date.";
    }
    const problem = await saveRecord(client, "documents", company_id, id, clean(form));
    if (problem) return problem;
    navigate("/documents");
  });

  const title = id ? "Edit document record" : "Add document record";
  if (!data) return <Page title={title}><Pending error={loadError} retry={reload} /></Page>;
  const { existing } = data;
  if (id && !existing) return <Page title={title}><Message kind="error">Document not found.</Message></Page>;

  const choices = data.subcontractors.filter((s) => !s.archived_at || s.id === existing?.subcontractor_id);
  if (choices.length === 0) {
    return (
      <Page title={title}>
        <p className="mb-3">Add a subcontractor first.</p>
        <Link className={primaryLink} to="/subcontractors/new">Add subcontractor</Link>
      </Page>
    );
  }
  const preselected = existing?.subcontractor_id ?? choices.find((s) => s.id === params.get("sub"))?.id ?? "";

  return (
    <Page title={title}>
      <form onSubmit={onSubmit} className={`${panel} max-w-xl p-5`}>
        {error && <Message kind="error">{error}</Message>}
        <label className="mb-4 block text-sm font-medium">
          Subcontractor
          <select name="subcontractor_id" required defaultValue={preselected} className={inputClass}>
            <option value="" disabled>Choose…</option>
            {choices.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label className="mb-4 block text-sm font-medium">
          Category
          <select name="category" required defaultValue={existing?.category ?? ""} className={inputClass}>
            <option value="" disabled>Choose…</option>
            {Object.entries(CATEGORIES).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
          </select>
        </label>
        <Field label="Title" name="title" maxLength={160} defaultValue={existing?.title} />
        <Field label="Reference (optional)" name="reference" maxLength={120} required={false} defaultValue={existing?.reference ?? ""} />
        <Field label="Issue date (optional)" name="issue_date" type="date" min="1990-01-01" max="2100-12-31" required={false} defaultValue={existing?.issue_date ?? ""} />
        <Field label="Expiry date (optional)" name="expiry_date" type="date" min="1990-01-01" max="2100-12-31" required={false} defaultValue={existing?.expiry_date ?? ""} />
        <Button disabled={busy}>Save</Button>
        <p className="mt-4 text-sm"><Link className={linkClass} to="/documents">Cancel</Link></p>
      </form>
    </Page>
  );
}
