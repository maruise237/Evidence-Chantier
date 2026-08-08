import { Link, useLocation, useNavigate } from "react-router-dom";
import { HomeIcon, ReportsIcon, ProfileIcon, CameraIcon } from "./Icon";
import type { Project } from "../lib/types";

interface TabBarProps {
  projects?: Project[];
}

export default function TabBar({ projects }: TabBarProps) {
  const { pathname } = useLocation();
  const navigate = useNavigate();

  if (!pathname.startsWith("/projects")) return null;
  if (pathname.endsWith("/new")) return null;

  const isChantiers =
    pathname === "/projects" ||
    (pathname.startsWith("/projects/") &&
      !pathname.startsWith("/projects/reports") &&
      !pathname.startsWith("/projects/profile"));

  const isReports = pathname.startsWith("/projects/reports");
  const isProfile = pathname.startsWith("/projects/profile");

  const projectId = isChantiers && pathname !== "/projects"
    ? pathname.split("/")[2]
    : undefined;

  const fabTarget = projectId
    ? `/projects/${projectId}/new`
    : projects?.[0]
      ? `/projects/${projects[0].id}/new`
      : "/projects";

  return (
    <>
      <button
        className="fab"
        aria-label="Nouvelle preuve"
        onClick={() => navigate(fabTarget)}
      >
        <CameraIcon size={20} />
      </button>
      <nav className="tabbar" role="navigation">
        <div className="tabbar-inner">
          <Link to="/projects" className={`tab ${isChantiers ? "tab--active" : ""}`}>
            <HomeIcon size={22} />
            <span>Chantiers</span>
          </Link>
          <Link to="/projects/reports" className={`tab ${isReports ? "tab--active" : ""}`}>
            <ReportsIcon size={22} />
            <span>Rapports</span>
          </Link>
          <Link to="/projects/profile" className={`tab ${isProfile ? "tab--active" : ""}`}>
            <ProfileIcon size={22} />
            <span>Profil</span>
          </Link>
        </div>
      </nav>
    </>
  );
}
