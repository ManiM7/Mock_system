import { useQuery } from "@tanstack/react-query";
import { BookOpenIcon, CodeXmlIcon, HistoryIcon, MoonIcon, ServerIcon, SunIcon } from "lucide-react";
import type * as React from "react";
import { NavLink, Outlet } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/overlays";
import { useTheme } from "@/hooks/use-theme";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/mocks", label: "Mock APIs", icon: ServerIcon },
  { to: "/history", label: "History", icon: HistoryIcon },
];

function BackendStatus() {
  const { isSuccess, isError } = useQuery({
    queryKey: ["health"],
    queryFn: async () => {
      const r = await fetch("/health");
      if (!r.ok) throw new Error("unhealthy");
      return r.json();
    },
    refetchInterval: 15_000,
    retry: false,
  });
  const label = isSuccess ? "Backend online" : isError ? "Backend unreachable" : "Checking backend…";
  return (
    <span className="flex items-center gap-2 text-xs text-muted-foreground">
      <span
        className={cn(
          "size-2 rounded-full",
          isSuccess ? "bg-success" : isError ? "bg-destructive" : "animate-pulse bg-muted-foreground",
        )}
      />
      {label}
    </span>
  );
}

export function AppLayout() {
  const { theme, toggle } = useTheme();
  return (
    <div className="flex h-full flex-col md:flex-row">
      <aside className="flex shrink-0 flex-row items-center gap-2 border-b bg-sidebar px-4 py-2 md:w-60 md:flex-col md:items-stretch md:border-r md:border-b-0 md:p-4">
        <div className="flex items-center gap-2.5 md:mb-6 md:px-2">
          <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <CodeXmlIcon className="size-4.5" />
          </div>
          <div className="hidden leading-tight sm:block">
            <div className="text-sm font-semibold">Mock Sandbox</div>
            <div className="text-[11px] text-muted-foreground">Mock &amp; replay APIs</div>
          </div>
        </div>
        <nav className="flex flex-1 gap-1 md:flex-none md:flex-col">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors",
                  isActive ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )
              }
            >
              <Icon className="size-4" />
              {label}
            </NavLink>
          ))}
          <a
            href="/docs"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <BookOpenIcon className="size-4" />
            <span className="hidden sm:inline">API docs</span>
          </a>
        </nav>
        <div className="flex items-center gap-2 md:mt-auto md:justify-between md:px-2">
          <span className="hidden md:inline">
            <BackendStatus />
          </span>
          <Tooltip content={theme === "dark" ? "Light mode" : "Dark mode"}>
            <Button variant="ghost" size="icon-sm" onClick={toggle} aria-label="Toggle theme">
              {theme === "dark" ? <SunIcon /> : <MoonIcon />}
            </Button>
          </Tooltip>
        </div>
      </aside>
      <main className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-6xl px-4 py-6 md:px-8 md:py-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  breadcrumb,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  breadcrumb?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0 space-y-1">
        {breadcrumb && <div className="text-sm text-muted-foreground">{breadcrumb}</div>}
        <h1 className="truncate text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
