import type { ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router";
import { useAuth } from "./auth";
import ForgotPassword from "./pages/ForgotPassword";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Register from "./pages/Register";
import ResetPassword from "./pages/ResetPassword";
import { Card, Shell } from "./ui";

/** Sends visitors to the right side of the login wall. */
function Gate({ signedIn, children }: { signedIn: boolean; children: ReactNode }) {
  const { session } = useAuth();
  if (session === undefined) return <Card title="Loading">Please wait…</Card>;
  if (Boolean(session) !== signedIn) return <Navigate to={signedIn ? "/login" : "/"} replace />;
  return children;
}

export default function App() {
  return (
    <Shell>
      <Routes>
        <Route path="/" element={<Gate signedIn><Home /></Gate>} />
        <Route path="/login" element={<Gate signedIn={false}><Login /></Gate>} />
        <Route path="/register" element={<Gate signedIn={false}><Register /></Gate>} />
        <Route path="/forgot-password" element={<Gate signedIn={false}><ForgotPassword /></Gate>} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Shell>
  );
}
