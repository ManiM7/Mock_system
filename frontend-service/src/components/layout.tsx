// Page frame: top bar with the two pages (Mock APIs, History) and the current page below it.
import { HistoryIcon, ServerIcon } from "lucide-react";
import type { ReactNode } from "react";
import { NavLink, Outlet } from "react-router-dom";

import { cn } from "@/lib/utils";

const PAGES = [
  { to: "/mocks", label: "Mock APIs", icon: ServerIcon },
  { to: "/history", label: "History", icon: HistoryIcon },
];

export function Layout() {
  return (
    <div className="min-h-full">
      <header className="sticky top-0 z-40 border-b bg-card/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-8 px-4 md:px-8">
          <span className="flex items-center gap-2 py-3.5 font-semibold tracking-tight">
            <span aria-hidden className="grid size-6 place-items-center rounded-md bg-foreground font-mono text-[11px] text-background">
              {"{}"}
            </span>
            Mock &amp; Replay Sandbox
          </span>
          <nav className="flex gap-1 self-stretch">
            {PAGES.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  cn(
                    "-mb-px flex items-center gap-2 border-b-2 px-3 text-sm font-medium transition-colors",
                    isActive
                      ? "border-primary text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground",
                  )
                }
              >
                <Icon className="size-4" />
                {label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 md:px-8">
        <Outlet />
      </main>
    </div>
  );
}

export function PageHeader({ title, description, actions }: { title: string; description: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="max-w-[65ch] text-sm text-muted-foreground">{description}</p>
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  );
}
