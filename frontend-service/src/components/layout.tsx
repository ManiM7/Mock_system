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
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-4 py-3 md:px-8">
          <span className="font-semibold">Mock &amp; Replay Sandbox</span>
          <nav className="flex gap-1">
            {PAGES.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium",
                    isActive ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted",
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
      <main className="mx-auto max-w-6xl px-4 py-6 md:px-8">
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
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  );
}
