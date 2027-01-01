"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { CalendarDays, FileText, LogOut, Mail, Menu, Receipt, Wrench, X } from "lucide-react";
import { CompanyBrandMark } from "@/components/company-brand-mark";
import { logoutPortalAction } from "@/server/actions";

const NAV = [
  { href: "requests", label: "Requests", icon: Wrench },
  { href: "quotes", label: "Quotes", icon: FileText },
  { href: "appointments", label: "Appointments", icon: CalendarDays },
  { href: "invoices", label: "Invoices", icon: Receipt },
  { href: "contact", label: "Contact Us", icon: Mail },
] as const;

export function PortalShell({
  token,
  companyName,
  clientName,
  brandColor,
  logoUrl,
  showQuotes = true,
  showInvoices = true,
  children,
}: {
  token: string;
  companyName: string;
  clientName: string;
  brandColor: string;
  logoUrl?: string | null;
  showQuotes?: boolean;
  showInvoices?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const base = `/portal/${token}`;

  const nav = (
    <nav className="space-y-1">
      {NAV.filter((item) => (item.href === "quotes" ? showQuotes : item.href === "invoices" ? showInvoices : true)).map((item) => {
        const href = `${base}/${item.href}`;
        const active = pathname === href || pathname.startsWith(`${href}/`) || (item.href === "quotes" && pathname.includes("/quotes/")) || (item.href === "invoices" && pathname.includes("/invoices/"));
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={href}
            onClick={() => setOpen(false)}
            className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${active ? "bg-[#f8fafc] font-medium text-[#0f172a]" : "text-[#64748b] hover:bg-[#f8fafc] hover:text-[#0f172a]"}`}
          >
            <Icon className="h-4 w-4" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-white text-[#0f172a]">
      <div className="flex min-h-screen">
        <aside className="hidden w-64 shrink-0 border-r border-[#e2e8f0] bg-white px-4 py-6 lg:block">
          <div className="mb-6 px-2">
            <p className="text-xs uppercase tracking-[0.16em]" style={{ color: brandColor }}>
              Client portal
            </p>
            <div className="mt-1">
              <CompanyBrandMark
                companyName={companyName}
                logoUrl={logoUrl}
                nameClassName="font-serif text-2xl"
                logoClassName="h-12 w-auto max-w-full"
              />
            </div>
            <p className="mt-1 text-sm text-[#64748b]">{clientName}</p>
          </div>
          {nav}
          <form action={logoutPortalAction} className="mt-6 px-2">
            <button type="submit" className="inline-flex items-center gap-2 text-sm text-[#64748b] hover:text-[#0f172a]">
              <LogOut className="h-4 w-4" />
              Log Out
            </button>
          </form>
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex items-center justify-between border-b border-[#e2e8f0] px-4 py-3 lg:hidden">
            <div>
              <CompanyBrandMark
                companyName={companyName}
                logoUrl={logoUrl}
                nameClassName="font-serif text-lg"
                logoClassName="h-8 w-auto max-w-[10rem]"
              />
              <p className="text-xs text-[#64748b]">{clientName}</p>
            </div>
            <button type="button" aria-label={open ? "Close menu" : "Open menu"} className="rounded-md p-2 hover:bg-[#f8fafc]" onClick={() => setOpen((value) => !value)}>
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </header>
          {open ? (
            <div className="border-b border-[#e2e8f0] px-4 py-3 lg:hidden">
              {nav}
              <form action={logoutPortalAction} className="mt-3">
                <button type="submit" className="inline-flex items-center gap-2 text-sm text-[#64748b]">
                  <LogOut className="h-4 w-4" />
                  Log Out
                </button>
              </form>
            </div>
          ) : null}
          <main className="flex-1 px-4 py-6 sm:px-8">{children}</main>
        </div>
      </div>
    </div>
  );
}
