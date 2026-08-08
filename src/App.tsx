import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation } from "react-router-dom";
import { getSession } from "./lib/auth";
import TabBar from "./components/TabBar";
import LoginPage from "./pages/LoginPage";
import ProjectsPage from "./pages/ProjectsPage";
import ProjectDetailPage from "./pages/ProjectDetailPage";
import NewEvidencePage from "./pages/NewEvidencePage";
import PublicReportPage from "./pages/PublicReportPage";
import ReportsPage from "./pages/ReportsPage";
import ProfilePage from "./pages/ProfilePage";

function AuthGuard() {
  const sess = getSession();
  if (!sess) return <Navigate to="/login" replace />;
  return <Outlet />;
}

function LoginGuard() {
  const sess = getSession();
  if (sess) return <Navigate to="/projects" replace />;
  return <Outlet />;
}

function BareLayout() {
  return (
    <div className="app app-main app-main--bare">
      <Outlet />
    </div>
  );
}

function AppLayout() {
  const location = useLocation();
  const hideTabBar = location.pathname.endsWith("/new");

  return (
    <div className="app">
      <main className="app-main">
        <Outlet />
      </main>
      {!hideTabBar && <TabBar />}
    </div>
  );
}

function NotFound() {
  return (
    <div className="app app-main app-main--bare">
      <div className="empty-state">
        <p style={{ fontSize: "2rem" }}>404</p>
        <p className="muted">Page introuvable.</p>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Login */}
        <Route element={<LoginGuard />}>
          <Route element={<BareLayout />}>
            <Route path="/login" element={<LoginPage />} />
          </Route>
        </Route>

        {/* Public report */}
        <Route element={<BareLayout />}>
          <Route path="/report/:shareToken" element={<PublicReportPage />} />
        </Route>

        {/* Authenticated app */}
        <Route element={<AuthGuard />}>
          <Route element={<AppLayout />}>
            <Route path="/projects" element={<ProjectsPage />} />
            <Route path="/projects/reports" element={<ReportsPage />} />
            <Route path="/projects/profile" element={<ProfilePage />} />
            <Route path="/projects/new" element={<ProjectsPage />} />
            <Route path="/projects/:id" element={<ProjectDetailPage />} />
            <Route path="/projects/:id/new" element={<NewEvidencePage />} />
          </Route>
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  );
}
