import {
  BarChart3,
  Calendar,
  Coins,
  FileText,
  Files,
  Landmark,
  LayoutDashboard,
  Package,
  Receipt,
  ScrollText,
  Settings as SettingsIcon,
  ShieldCheck,
  ShoppingCart,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { NavLink } from "react-router-dom";
import { branding } from "../../config/branding.config";
import { useAuth } from "../../context/AuthContext";

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  adminOnly?: boolean;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: "Overview",
    items: [{ to: "/", label: "Dashboard", icon: LayoutDashboard, end: true }],
  },
  {
    label: "Trading",
    items: [
      { to: "/sales", label: "Sales", icon: ShoppingCart },
      { to: "/purchases", label: "Purchases", icon: Package },
      { to: "/expenses", label: "Fixed Expenses", icon: Receipt },
    ],
  },
  {
    label: "Finance",
    items: [
      { to: "/ledger", label: "Ledger", icon: Landmark },
      { to: "/reports", label: "Reports", icon: BarChart3 },
    ],
  },
  {
    label: "People",
    items: [
      { to: "/employees", label: "Employees", icon: Users },
      { to: "/attendance", label: "Attendance", icon: Calendar },
      { to: "/salary", label: "Salary & Statutory", icon: Wallet },
      { to: "/payslips", label: "Payslips", icon: FileText },
      { to: "/advances", label: "Advances", icon: Coins },
    ],
  },
  {
    label: "Records",
    items: [{ to: "/documents", label: "Documents", icon: Files }],
  },
  {
    label: "Administration",
    items: [
      { to: "/settings", label: "Settings", icon: SettingsIcon },
      { to: "/admin", label: "Admin Console", icon: ShieldCheck, adminOnly: true },
      { to: "/audit", label: "Audit Logs", icon: ScrollText, adminOnly: true },
    ],
  },
];

export default function Sidebar() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <img src={branding.logoUrl} alt={branding.productName} />
        <div className="sidebar-brand-text">
          <strong>{branding.productName}</strong>
          <small>{branding.companyName}</small>
        </div>
      </div>

      <nav className="sidebar-nav" aria-label="Primary">
        {NAV_GROUPS.map((group) => {
          const items = group.items.filter((item) => !item.adminOnly || isAdmin);
          if (items.length === 0) return null;
          return (
            <div className="nav-group" key={group.label}>
              <div className="nav-group-label">{group.label}</div>
              {items.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  className={({ isActive }) =>
                    `nav-link${isActive ? " nav-link-active" : ""}`
                  }
                >
                  <Icon size={18} strokeWidth={1.9} />
                  <span>{label}</span>
                </NavLink>
              ))}
            </div>
          );
        })}
      </nav>

      <footer className="sidebar-foot">
        <div className="sidebar-company-meta">
          {branding.gstin && <span>GSTIN {branding.gstin}</span>}
          {branding.pan && <span>PAN {branding.pan}</span>}
        </div>
      </footer>
    </aside>
  );
}