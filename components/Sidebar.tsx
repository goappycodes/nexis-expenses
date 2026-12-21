"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Logo } from "@/components/Logo";

export type NavItem = { href: string; label: string; badge?: number; section?: string };

export function Sidebar({ items, user }: { items: NavItem[]; user: { name: string; role: string; initials: string } }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  // Highlight the most specific matching item only (so /expenses/new doesn't also light up /expenses).
  const matches = (href: string) => pathname === href || (href !== "/dashboard" && pathname.startsWith(href + "/"));
  const best = items.filter((i) => matches(i.href)).sort((a, b) => b.href.length - a.href.length)[0]?.href;
  const isActive = (href: string) => href === best;

  let lastSection: string | undefined;
  const nav = (
    <nav className="flex flex-col gap-0.5">
      {items.map((item) => {
        const header = item.section && item.section !== lastSection ? item.section : null;
        lastSection = item.section;
        const active = isActive(item.href);
        return (
          <div key={item.href}>
            {header && <p className="mt-6 mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-white/35">{header}</p>}
            <Link
              href={item.href}
              onClick={() => setOpen(false)}
              className={`group flex items-center justify-between rounded-lg px-3 py-2 text-[14px] transition ${
                active ? "bg-white/10 text-white" : "text-white/60 hover:bg-white/5 hover:text-white"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <span className={`h-1.5 w-1.5 rounded-full transition ${active ? "bg-crimson" : "bg-white/20 group-hover:bg-white/40"}`} />
                {item.label}
              </span>
              {item.badge ? (
                <span className="rounded-full bg-crimson px-2 py-px text-[11px] font-semibold tabular-nums text-white">{item.badge}</span>
              ) : null}
            </Link>
          </div>
        );
      })}
    </nav>
  );

  const footer = (
    <div className="border-t border-white/10 pt-4">
      <div className="flex items-center gap-3 px-1">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-crimson text-xs font-semibold text-white">{user.initials}</span>
        <div className="min-w-0">
          <p className="truncate text-sm text-white">{user.name}</p>
          <p className="text-[11px] uppercase tracking-[0.14em] text-white/40">{user.role}</p>
        </div>
      </div>
      <form action="/auth/signout" method="post" className="mt-3">
        <button className="w-full rounded-lg px-3 py-2 text-left text-[13px] text-white/50 transition hover:bg-white/5 hover:text-white">Sign out</button>
      </form>
    </div>
  );

  return (
    <>
      {/* Desktop */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col justify-between bg-ink px-4 py-6 lg:flex">
        <div className="min-h-0 overflow-y-auto">
          <Link href="/dashboard" className="mb-8 flex items-center gap-2 px-3">
            <Logo variant="white" className="h-5" />
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/40">Expenses</span>
          </Link>
          {nav}
        </div>
        {footer}
      </aside>

      {/* Mobile */}
      <header className="sticky top-0 z-30 flex items-center justify-between bg-ink px-4 py-3 lg:hidden">
        <Link href="/dashboard" className="flex items-center gap-2">
          <Logo variant="white" className="h-5" />
          <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/40">Expenses</span>
        </Link>
        <button
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-label="Menu"
          className="rounded-lg border border-white/15 px-3 py-1.5 text-sm text-white"
        >
          {open ? "Close" : "Menu"}
        </button>
      </header>
      {open && (
        <div className="fixed inset-x-0 top-[52px] bottom-0 z-30 flex flex-col justify-between overflow-y-auto bg-ink px-4 pb-6 pt-2 lg:hidden">
          {nav}
          <div className="mt-8">{footer}</div>
        </div>
      )}
    </>
  );
}
