import { createElement } from "react";
import { NavLink } from "react-router-dom";
import {
  FiBookOpen,
  FiCalendar,
  FiLayout,
  FiPlus,
} from "react-icons/fi";

const navigation = [
  { to: "/dashboard", label: "Overview", icon: FiLayout },
  { to: "/schedules", label: "My schedules", icon: FiCalendar },
  { to: "/PlanModeSelection", label: "Create a plan", icon: FiPlus },
  { to: "/documents", label: "Notes & learning", icon: FiBookOpen },
];

const AppShell = ({ children }) => (
  <div className="app-shell">
    <aside className="app-sidebar">
      <NavLink className="app-brand" to="/dashboard">
        <span className="app-brand-mark"><FiBookOpen aria-hidden="true" /></span>
        <span>Smart Study</span>
      </NavLink>
      <p className="app-nav-label">Workspace</p>
      <nav className="app-nav" aria-label="Main navigation">
        {navigation.map(({ to, label, icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) => `app-nav-link${isActive ? " active" : ""}`}
          >
            {createElement(icon, { "aria-hidden": "true" })}
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="app-sidebar-note">
        Make steady progress, one focused session at a time.
      </div>
    </aside>
    <div className="app-main">{children}</div>
  </div>
);

export default AppShell;
