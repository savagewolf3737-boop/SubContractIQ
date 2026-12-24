import { useCallback } from "react";
import { Link, useNavigate, useOutletContext, useParams } from "react-router";
import { useAuth, type Account } from "../auth";
import { clean, listSubcontractors, saveRecord } from "../data";
import { useLoad } from "../useLoad";
import { useSubmit } from "../useSubmit";
import { Button, Field, linkClass, Message, Page, panel, Pending } from "../ui";

export default function SubcontractorForm() {
  const { client } = useAuth();
  const { id } = useParams();
  const { company_id } = useOutletContext<Account>();
  const navigate = useNavigate();

  const load = useCallback(
    async () => (id ? ((await listSubcontractors(client)).find((s) => s.id === id) ?? null) : null),
    [client, id],
  );
  const { data: existing, error: loadError, reload } = useLoad(load);

  const { busy, error, onSubmit } = useSubmit(async (form) => {
    if (!form.name.trim()) return "Enter a name.";
    const problem = await saveRecord(client, "subcontractors", company_id, id, clean(form));
    if (problem) return problem;
    navigate("/subcontractors");
  });

  const title = id ? "Edit subcontractor" : "Add subcontractor";
  if (existing === undefined) return <Page title={title}><Pending error={loadError} retry={reload} /></Page>;
  if (id && existing === null) return <Page title={title}><Message kind="error">Subcontractor not found.</Message></Page>;

  return (
    <Page title={title}>
      <form onSubmit={onSubmit} className={`${panel} max-w-xl p-5`}>
        {error && <Message kind="error">{error}</Message>}
        <Field label="Name" name="name" maxLength={160} defaultValue={existing?.name} />
        <Field label="Trade (optional)" name="trade" maxLength={120} required={false} defaultValue={existing?.trade ?? ""} />
        <Field label="Contact name (optional)" name="contact_name" maxLength={120} required={false} defaultValue={existing?.contact_name ?? ""} />
        <Field label="Email (optional)" name="email" type="email" maxLength={254} required={false} defaultValue={existing?.email ?? ""} />
        <Field label="Phone (optional)" name="phone" type="tel" maxLength={40} required={false} defaultValue={existing?.phone ?? ""} />
        <Button disabled={busy}>Save</Button>
        <p className="mt-4 text-sm"><Link className={linkClass} to="/subcontractors">Cancel</Link></p>
      </form>
    </Page>
  );
}
