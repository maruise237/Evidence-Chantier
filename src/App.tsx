import { Routes, Route, Navigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { getSession, type LocalSession } from "./lib/auth";
import { flushQueue } from "./lib/uploadQueue";
import LoginPage from "./pages/LoginPage";
import ProjectsPage from "./pages/ProjectsPage";
import ProjectDetailPage from "./pages/ProjectDetailPage";
import NewEvidencePage from "./pages/NewEvidencePage";
import PublicReportPage from "./pages/PublicReportPage";

export default function App() {
  const [session, setSession] = useState<LocalSession | null>(null);
  const [bootstrapped, setBootstrapped] = useState(false);

  useEffect(() => {
    setSession(getSession());
    setBootstrapped(true);
    // Flush offline queue une fois au boot, et à chaque retour online.
    if (navigator.onLine) void flushQueue();
    const onOnline = () => { void flushQueue(); };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, []);

  if (!bootstrapped) return null;

  return (
    <Routes>
      {/* Routes publiques — diaspora */}
      <Route path="/report/:shareToken" element={<PublicReportPage />} />

      {/* Routes chef — auth requise */}
      <Route path="/login" element={<LoginPage onLogin={setSession} />} />
      <Route
        path="/projects"
        element={session ? <ProjectsPage session={session} /> : <Navigate to="/login" />}
      />
      <Route
        path="/projects/:projectId"
        element={session ? <ProjectDetailPage session={session} /> : <Navigate to="/login" />}
      />
      <Route
        path="/projects/:projectId/new"
        element={session ? <NewEvidencePage session={session} /> : <Navigate to="/login" />}
      />

      <Route path="*" element={<Navigate to={session ? "/projects" : "/login"} />} />
    </Routes>
  );
}
