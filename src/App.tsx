import type { ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router";
import { useAuth } from "./auth";
import AccountPage from "./pages/AccountPage";
import Dashboard from "./pages/Dashboard";
import DocumentForm from "./pages/DocumentForm";
import Documents from "./pages/Documents";
import ForgotPassword from "./pages/ForgotPassword";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Register from "./pages/Register";
import ResetPassword from "./pages/ResetPassword";
import SubcontractorForm from "./pages/SubcontractorForm";
import Subcontractors from "./pages/Subcontractors";
import { Card, Shell } from "./ui";

/** Sends visitors to the right side of the login wall. */
function Gate({ signedIn, children }: { signedIn: boolean; children: ReactNode }) {
  const { session, needsPassword } = useAuth();
  if (session === undefined) return <Card title="Loading">Please wait…</Card>;
  // Invited (or recovering) people choose a password before anything else.
  if (session && needsPassword) return <Navigate to="/reset-password" replace />;
  if (Boolean(session) !== signedIn) return <Navigate to={signedIn ? "/login" : "/"} replace />;
  return children;
}

export default function App() {
  return (
    <Shell>
      <Routes>
        <Route path="/" element={<Gate signedIn><Home /></Gate>}>
          <Route index element={<Dashboard />} />
          <Route path="subcontractors" element={<Subcontractors />} />
          <Route path="subcontractors/new" element={<SubcontractorForm key="new" />} />
          <Route path="subcontractors/:id" element={<SubcontractorForm />} />
          <Route path="documents" element={<Documents />} />
          <Route path="documents/new" element={<DocumentForm key="new" />} />
          <Route path="documents/:id" element={<DocumentForm />} />
          <Route path="account" element={<AccountPage />} />
        </Route>
        <Route path="/login" element={<Gate signedIn={false}><Login /></Gate>} />
        <Route path="/register" element={<Gate signedIn={false}><Register /></Gate>} />
        <Route path="/forgot-password" element={<Gate signedIn={false}><ForgotPassword /></Gate>} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Shell>
  );
}
