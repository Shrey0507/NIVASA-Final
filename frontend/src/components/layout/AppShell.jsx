import { Outlet, useLocation } from "react-router-dom";

import { Topbar } from "./Topbar";
import { FloatingPageNav } from "./FloatingPageNav";

/**
 * Shared shell for the admin and student experiences. Keeping one shell makes
 * both dashboards feel like the same product while allowing different nav.
 */
export function AppShell({
  nav,
  subtitle,
  user,
  role,
  onLogout,
  title,
  actions,
  showNotifications = false,
  profile,
}) {
  const { pathname } = useLocation();
  const current = [...nav]
    .sort((a, b) => b.to.length - a.to.length)
    .find((item) =>
      item.end ? pathname === item.to : pathname.startsWith(item.to),
    );
  const resolvedTitle = title ?? current?.label ?? "Dashboard";

  return (
    <div className="min-h-screen bg-background">
      <div className="flex min-h-screen flex-col">
        <Topbar
          title={resolvedTitle}
          nav={nav}
          subtitle={subtitle}
          user={user}
          role={role}
          onLogout={onLogout}
          actions={actions}
          showNotifications={showNotifications}
          profile={profile}
        />
        <main className="relative flex flex-1 flex-col gap-6 p-4 pb-28 sm:p-6 sm:pb-28">
          <div key={pathname} className="page-transition flex min-h-full flex-1 flex-col gap-6">
            <Outlet />
          </div>
        </main>
        <FloatingPageNav items={nav} />
      </div>
    </div>
  );
}
