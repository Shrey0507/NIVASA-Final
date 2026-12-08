import { Outlet, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";

import { AppSidebar } from "./AppSidebar";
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
      <AppSidebar
        items={nav}
        subtitle={subtitle}
        user={user}
        role={role}
        onLogout={onLogout}
        className="fixed inset-y-0 left-0 z-40 hidden lg:flex"
      />

      <div className="flex min-h-screen flex-col lg:pl-[264px]">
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
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={pathname} className="flex min-h-full flex-1 flex-col gap-6" initial={{ opacity: 0, y: 12, filter: "blur(3px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} exit={{ opacity: 0, y: -8, filter: "blur(2px)" }} transition={{ duration: 0.2, ease: "easeOut" }}>
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
        <FloatingPageNav items={nav} />
      </div>
    </div>
  );
}
