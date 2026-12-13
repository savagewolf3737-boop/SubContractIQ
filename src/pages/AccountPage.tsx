import { Link, useOutletContext } from "react-router";
import { useAuth, type Account } from "../auth";
import { linkClass, Page, panel } from "../ui";

export default function AccountPage() {
  const { session } = useAuth();
  const { company_name, role } = useOutletContext<Account>();
  return (
    <Page title="Account">
      <dl className={`${panel} max-w-xl p-5 text-sm`}>
        <dt className="font-medium">Company</dt>
        <dd className="mb-3">{company_name}</dd>
        <dt className="font-medium">Email</dt>
        <dd className="mb-3">{session?.user.email}</dd>
        <dt className="font-medium">Role</dt>
        <dd>{role}</dd>
      </dl>
      <p className="mt-4 text-sm"><Link className={linkClass} to="/reset-password">Change password</Link></p>
    </Page>
  );
}
