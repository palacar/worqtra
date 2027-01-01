"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  BarChart3,
  BookOpen,
  Briefcase,
  Building2,
  CalendarDays,
  Clock3,
  DollarSign,
  FileText,
  Inbox,
  Kanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Receipt,
  Search,
  Settings,
  TicketPercent,
  Users,
  Wallet,
  Wrench,
  X,
} from "lucide-react";
import { GlobalSearch } from "@/components/global-search";
import { NotificationBell } from "@/components/notification-bell";
import { LanguageToggle } from "@/components/language-toggle";
import { WorqtraMark } from "@/components/worqtra-mark";
import { logoutAction } from "@/server/actions";
import type { Lang } from "@/lib/i18n";
import type { NavIcon, NavItem } from "@/lib/nav";
import { cn } from "@/lib/utils";

const ICONS: Record<NavIcon, typeof LayoutDashboard> = {
  dashboard: LayoutDashboard,
  pipeline: Kanban,
  schedule: CalendarDays,
  clients: Users,
  requests: Inbox,
  forms: FileText,
  pricebook: BookOpen,
  estimates: FileText,
  jobs: Briefcase,
  invoices: Receipt,
  time: Clock3,
  expenses: Wallet,
  books: BookOpen,
  reports: BarChart3,
  team: Users,
  settings: Settings,
  companies: Building2,
  promos: TicketPercent,
  support: Inbox,
  vendors: Wrench,
  opportunities: Inbox,
  revenue: DollarSign,
  metrics: BarChart3,
  backups: BookOpen,
  health: Clock3,
  payouts: Wallet,
};

function active(pathname: string, href: string) {
  if (href === "/dashboard" || href === "/master") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Shell({
  section,
  title,
  subtitle,
  userName,
  nav,
  banner,
  topBanner,
  searchPlaceholder = "Search clients, jobs, invoices",
  language = "en",
  showLanguage = false,
  accountLabel = "Account",
  signOutLabel = "Sign out",
  moreLabel = "More",
  closeLabel = "Close",
  children,
}: {
  section: string;
  title: string;
  subtitle: string;
  userName: string;
  nav: NavItem[];
  banner?: string | null;
  topBanner?: React.ReactNode;
  searchPlaceholder?: string;
  language?: Lang;
  showLanguage?: boolean;
  accountLabel?: string;
  signOutLabel?: string;
  moreLabel?: string;
  closeLabel?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const primary = nav.filter((item) => item.primary).slice(0, 4);

  const links = (onNavigate?: () => void) =>
    nav.map((item) => {
      const Icon = ICONS[item.icon];
      const on = active(pathname, item.href);
      return (
        <Link
          key={item.href}
          href={item.href}
          onClick={onNavigate}
          className={cn(
            "flex items-center gap-3 rounded-lg px-3 py-2 text-sm",
            on ? "bg-white/10 text-white" : "text-stone-300 hover:bg-white/5 hover:text-white",
          )}
        >
          <Icon className="h-4 w-4" />
          <span className="flex-1">{item.label}</span>
          {item.badge ? <span className="rounded-full bg-copper px-1.5 text-[10px] font-semibold text-white">{item.badge}</span> : null}
        </Link>
      );
    });

  return (
    <div className="flex min-h-screen bg-white">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-ink text-sand lg:flex">
        <div className="px-5 pb-4 pt-6">
          <Link href={nav[0]?.href ?? "/"} className="flex items-center gap-2">
            <WorqtraMark size={32} />
            <span className="font-serif text-xl text-white">Worqtra</span>
          </Link>
          <p className="mt-4 text-[11px] uppercase tracking-[0.16em] text-stone-500">{section}</p>
          <p className="truncate text-sm text-white">{title}</p>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3">{links()}</nav>
        <div className="shrink-0 border-t border-white/10 p-4">
          <p className="truncate text-sm text-white">{userName}</p>
          <p className="text-xs text-stone-300">{subtitle}</p>
          {showLanguage ? (
            <div className="mt-3">
              <LanguageToggle language={language} />
            </div>
          ) : null}
          <div className="mt-3 flex gap-3 text-xs text-stone-300">
            <Link href="/account" className="hover:text-white">
              {accountLabel}
            </Link>
            <form action={logoutAction}>
              <button className="inline-flex items-center gap-1 text-stone-300 hover:text-white" type="submit">
                <LogOut className="h-3.5 w-3.5" /> {signOutLabel}
              </button>
            </form>
          </div>
        </div>
      </aside>

      {open ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button className="absolute inset-0 bg-ink/50" aria-label="Close menu" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-72 flex-col bg-ink p-4 text-sand">
            <div className="mb-4 flex items-center justify-between">
              <span className="flex items-center gap-2">
                <WorqtraMark size={28} />
                <span className="font-serif text-xl text-white">Worqtra</span>
              </span>
              <button onClick={() => setOpen(false)} aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="space-y-1">{links(() => setOpen(false))}</nav>
            {showLanguage ? (
              <div className="mt-4">
                <LanguageToggle language={language} />
              </div>
            ) : null}
            <Link href="/account" onClick={() => setOpen(false)} className="mt-4 block text-sm text-stone-300">
              {accountLabel}
            </Link>
          </div>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-line bg-[#f8fafc]/95 px-4 py-3 backdrop-blur lg:hidden">
          {searchOpen ? (
            <div className="flex w-full items-center gap-2">
              <GlobalSearch autoFocus onNavigate={() => setSearchOpen(false)} placeholder={searchPlaceholder} />
              <button type="button" className="shrink-0 text-sm text-copper" onClick={() => setSearchOpen(false)}>
                {closeLabel}
              </button>
            </div>
          ) : (
            <>
              <button onClick={() => setOpen(true)} aria-label="Open menu" className="rounded-md p-2 hover:bg-white">
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0 flex-1 text-center">
                <p className="truncate text-sm font-medium">{title}</p>
                <p className="truncate text-xs text-stone-500">{subtitle}</p>
              </div>
              {showLanguage ? <LanguageToggle language={language} tone="light" /> : null}
              <NotificationBell />
              <button type="button" aria-label="Search" onClick={() => setSearchOpen(true)} className="rounded-md p-2 hover:bg-white">
                <Search className="h-5 w-5" />
              </button>
              <form action={logoutAction}>
                <button aria-label={signOutLabel} type="submit" className="rounded-md p-2 hover:bg-white">
                  <LogOut className="h-4 w-4" />
                </button>
              </form>
            </>
          )}
        </header>
        <div className="no-print sticky top-0 z-30 hidden items-center justify-end border-b border-line bg-[#f8fafc]/95 px-8 py-3 backdrop-blur lg:flex">
          <div className="flex w-full items-center justify-end gap-3">
            <div className="w-full max-w-md">
              <GlobalSearch placeholder={searchPlaceholder} />
            </div>
            <NotificationBell />
          </div>
        </div>
        {topBanner}
        {banner ? (
          <div className="no-print border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-950 sm:px-8">{banner}</div>
        ) : null}
        <main className="flex-1 px-4 py-6 pb-[calc(6.5rem+env(safe-area-inset-bottom))] sm:px-8 lg:pb-10">{children}</main>
        <footer className="no-print border-t border-line px-4 py-3 text-xs text-stone-500 sm:px-8">
          <a className="mr-3" href="/terms">Terms</a>
          <a className="mr-3" href="/privacy">Privacy</a>
          <a href="/data-processing">Data agreement</a>
        </footer>
      </div>

      <nav className="no-print fixed inset-x-0 bottom-0 z-30 grid border-t border-line bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" style={{ gridTemplateColumns: `repeat(${primary.length + (nav.length > primary.length ? 1 : 0)}, minmax(0, 1fr))` }}>
        {primary.map((item) => {
          const Icon = ICONS[item.icon];
          const on = active(pathname, item.href);
          return (
            <Link key={item.href} href={item.href} className={cn("flex flex-col items-center gap-1 py-2 text-[11px]", on ? "text-copper" : "text-stone-500")}>
              <Icon className="h-4 w-4" />
              {item.label}
            </Link>
          );
        })}
        {nav.length > primary.length ? (
          <button onClick={() => setOpen(true)} className="flex flex-col items-center gap-1 py-2 text-[11px] text-stone-500">
            <Menu className="h-4 w-4" />
            {moreLabel}
          </button>
        ) : null}
      </nav>
    </div>
  );
}
