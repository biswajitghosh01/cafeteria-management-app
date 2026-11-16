import { ChevronRight, LogOut } from "lucide-react";
import { useLocation } from "react-router-dom";
import { branding } from "../../config/branding.config";
import { useAuth } from "../../context/AuthContext";

/** Human label for each route, used for the breadcrumb in the topbar. */
const ROUTE_LABELS: Record<string, string> = {
  "/": "Dashboard",
  "/sales": "Sales",
  "/purchases": "Purchases",
  "/expenses": "Fixed Expenses",
  "/ledger": "Ledger",
  "/reports": "Reports",
  "/employees": "Employees",
  "/attendance": "Attendance",
  "/salary": "Salary & Statutory",
  "/payslips": "Payslips",
  "/advances": "Advances",
  "/documents": "Documents",
  "/settings": "Settings",
  "/admin": "Admin Console",
  "/audit": "Audit Logs",
};

function initials(name?: string | null): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function Topbar() {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const current = ROUTE_LABELS[pathname] ?? "Dashboard";
  const isAdmin = user?.role === "admin";

  return (
    <header className="topbar">
      <div className="topbar-left">
        <nav className="topbar-crumb" aria-label="Breadcrumb">
          <span>{branding.productName}</span>
          <ChevronRight size={14} className="sep" />
          <span className="current">{current}</span>
        </nav>
      </div>
      <div className="topbar-right">
        <div className="user-chip">
          <span className="avatar" aria-hidden="true">
            {initials(user?.full_name)}
          </span>
          <div className="user-chip-text">
            <strong>{user?.full_name}</strong>
            <small>{isAdmin ? "Administrator" : "Counter"}</small>
          </div>
        </div>
        <button
          className="icon-btn"
          onClick={logout}
          title="Sign out"
          aria-label="Sign out"
        >
          <LogOut size={18} />
        </button>
      </div>
    </header>
  );
}