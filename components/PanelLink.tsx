"use client";

import Link, { useLinkStatus } from "next/link";

function Pending() {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden
      className={`pointer-events-none absolute inset-0 bg-crimson/[0.06] transition-opacity ${pending ? "animate-pulse opacity-100" : "opacity-0"}`}
    />
  );
}

/**
 * Opens an expense in the side panel without jumping the list's scroll position.
 * `stretch` makes the link cover its nearest positioned ancestor (a whole table row).
 */
export function PanelLink({
  href,
  className = "",
  active,
  stretch,
  children,
}: {
  href: string;
  className?: string;
  active?: boolean;
  stretch?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={active ? "true" : undefined}
      className={`${stretch ? "after:absolute after:inset-0" : "relative"} ${className}`}
    >
      {children}
      <Pending />
    </Link>
  );
}
