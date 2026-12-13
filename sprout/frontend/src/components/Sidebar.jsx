import AscendLogo from "./AscendLogo";
import { NavLink, useNavigate } from "react-router-dom";
import { Home, ListChecks, ListTodo, FolderKanban, BookOpen, BarChart3, User, LogOut } from "lucide-react";
import { useAuth } from "../context/AuthContext";

const LINKS = [
  { to: "/dashboard", label: "Dashboard", Icon: Home, end: true },
  { to: "/habits", label: "Habits", Icon: ListChecks },
  { to: "/todos", label: "Tasks", Icon: ListTodo },
  { to: "/projects", label: "Projects", Icon: FolderKanban },
  { to: "/journal", label: "Journal", Icon: BookOpen },
  { to: "/analytics", label: "Analytics", Icon: BarChart3 },
  { to: "/profile", label: "Profile", Icon: User },
];

export default function Sidebar() {
  const { logout } = useAuth();
  const navigate = useNavigate();
    const handleLogout = async () => {
        const signedOut = await logout();
        navigate(signedOut ? "/" : "/login");
    };
  return (
    <aside
      className="w-[175px] shrink-0 h-screen sticky top-0 flex flex-col"
      style={{
        background: "var(--surface)",
        borderRight: "1px solid var(--border)"
      }}    >
      <div className="h-[78px] px-5 flex items-center border-b" style={{ borderColor: "var(--border)" }}>
        <AscendLogo className="w-9 h-9" themed />

        <span
            className="ml-3 font-black text-[20px] tracking-[-0.02em]"
            style={{ color: "var(--text)" }}
        >
  ASCEND
</span>
      </div>

      <nav className="flex-1 px-4 py-6 grid gap-3 content-start">
        {LINKS.map(({ to, label, Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className="flex items-center gap-3 px-2 py-2 rounded-xl text-[14px] font-medium hover:bg-[var(--surface-2)] aria-[current=page]:bg-[var(--surface-2)]"
            style={({ isActive }) => ({
              color: isActive ? "var(--accent)" : "var(--text-muted)",
            })}
          >
            <Icon size={16} strokeWidth={2.1} />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="px-4 pb-5 pt-4 border-t grid gap-2" style={{ borderColor: "var(--border)" }}>
        <button
          onClick={handleLogout}
          className="flex items-center gap-3 px-2 py-2 rounded-xl text-[14px] font-medium text-left hover:bg-[var(--surface-2)]"
          style={{ color: "var(--text-muted)" }}
        >
          <LogOut size={16} strokeWidth={2.1} />
          <span>Sign out</span>
        </button>
      </div>
    </aside>
  );
}
