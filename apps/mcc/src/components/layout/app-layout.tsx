import { BarChart3Icon, CalendarCheckIcon, MedalIcon, MonitorIcon, PuzzleIcon, TrophyIcon, UsersIcon } from "lucide-react";
import { NavLink, Outlet } from "react-router";
import { cn } from "cn";

import { IssuerButton } from "@/components/issuer-button";
import { Toaster } from "@/components/ui/sonner";

const navItems = [
  { to: "/", label: "予約一覧", icon: CalendarCheckIcon, end: true },
  { to: "/dashboard", label: "ダッシュボード", icon: BarChart3Icon, end: false },
  { to: "/mistery", label: "謎解き管理", icon: PuzzleIcon, end: false },
  { to: "/users", label: "ユーザー管理", icon: UsersIcon, end: false },
  { to: "/ranking", label: "ランキング", icon: TrophyIcon, end: false },
  { to: "/monitor", label: "会場モニター", icon: MonitorIcon, end: true },
  { to: "/monitor/result", label: "スコアリザルト", icon: MedalIcon, end: false },
];

export function AppLayout() {
  return (
    <div className="flex min-h-svh bg-muted/40">
      <aside className="hidden w-56 shrink-0 flex-col border-r bg-background p-4 sm:flex">
        <div className="mb-6 px-2">
          <p className="text-sm font-semibold">OCF</p>
          <p className="text-xs text-muted-foreground">予約管理</p>
        </div>
        <nav className="flex flex-col gap-1">
          {navItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors",
                  isActive
                    ? "bg-accent font-medium text-accent-foreground"
                    : "text-muted-foreground hover:bg-accent/50 hover:text-foreground",
                )
              }
            >
              <Icon className="size-4" />
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between border-b bg-background px-4">
          <p className="text-sm font-medium sm:hidden">OCF予約管理</p>
          <nav className="flex items-center gap-1 sm:hidden">
            {navItems.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                aria-label={label}
                className={({ isActive }) =>
                  cn(
                    "flex items-center justify-center rounded-md p-2 transition-colors",
                    isActive
                      ? "bg-accent text-accent-foreground"
                      : "text-muted-foreground hover:bg-accent/50 hover:text-foreground",
                  )
                }
              >
                <Icon className="size-4" />
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto">
            <IssuerButton />
          </div>
        </header>
        <main className="flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>

      <Toaster />
    </div>
  );
}
