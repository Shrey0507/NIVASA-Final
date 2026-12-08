import { NavLink, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";

export function FloatingPageNav({ items }) {
  const { pathname } = useLocation();
  const active = [...items].sort((a, b) => b.to.length - a.to.length).find((item) =>
    item.end ? pathname === item.to : pathname.startsWith(item.to)
  );
  return (
    <nav aria-label="Floating page navigation" className="fixed bottom-4 left-1/2 z-50 w-[calc(100%-1.5rem)] max-w-max -translate-x-1/2 rounded-3xl border border-border/70 bg-background/90 p-2 shadow-2xl shadow-black/10 backdrop-blur-xl sm:bottom-6">
      <div className="flex max-w-[calc(100vw-2rem)] items-center gap-1.5 overflow-x-auto">
        {items.map((item) => {
          const Icon = item.icon;
          return <NavLink key={item.to} to={item.to} end={item.end} title={item.label} aria-label={item.label}
            className={({ isActive }) => cn("relative flex shrink-0 items-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold text-muted-foreground transition-all duration-200 hover:bg-accent hover:text-accent-foreground sm:px-5", isActive && "bg-primary text-primary-foreground shadow-md shadow-primary/20")}>
            <Icon className="size-5" /><span className="hidden whitespace-nowrap sm:inline">{item.label}</span>
            {active?.to === item.to && <span className="absolute -bottom-0.5 left-1/2 h-0.5 w-4 -translate-x-1/2 rounded-full bg-current sm:hidden" />}
          </NavLink>;
        })}
      </div>
    </nav>
  );
}
