import Link from "next/link";
import type { ExpenseStatus } from "@/lib/types";
import { STATUS_SHORT } from "@/lib/format";

const STATUS_STYLE: Record<ExpenseStatus, string> = {
  submitted: "bg-amber-50 text-amber-800 ring-amber-200",
  approved: "bg-sky-50 text-sky-800 ring-sky-200",
  rejected: "bg-crimson/10 text-crimson-dark ring-crimson/25",
  reimbursed: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  withdrawn: "bg-paper-2 text-muted ring-line",
};

export function StatusBadge({ status }: { status: ExpenseStatus }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${STATUS_STYLE[status]}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {STATUS_SHORT[status]}
    </span>
  );
}

export function PageHeader({
  kicker,
  title,
  description,
  actions,
}: {
  kicker?: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <header className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {kicker && <p className="kicker">{kicker}</p>}
        <h1 className="display mt-1 text-3xl sm:text-4xl">{title}</h1>
        {description && <p className="mt-3 max-w-2xl text-[15px] leading-6 text-muted">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: { href: string; label: string } }) {
  return (
    <div className="card flex flex-col items-start gap-2 px-5 py-8 sm:items-center sm:text-center">
      <p className="display text-2xl">{title}</p>
      {body && <p className="max-w-md text-sm text-muted">{body}</p>}
      {action && (
        <Link href={action.href} className="btn btn-crimson mt-2">
          {action.label} <span aria-hidden>→</span>
        </Link>
      )}
    </div>
  );
}

export function Stat({ label, value, sub, accent }: { label: string; value: React.ReactNode; sub?: React.ReactNode; accent?: boolean }) {
  return (
    <div className={`card px-4 py-3 ${accent ? "border-crimson/30 bg-crimson/[0.03]" : ""}`}>
      <p className="kicker">{label}</p>
      <p className="display mt-1 text-2xl tabular-nums">{value}</p>
      {sub && <p className="mt-1.5 text-xs text-muted">{sub}</p>}
    </div>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "error" | "success" | "warn"; children: React.ReactNode }) {
  const styles = {
    info: "border-line bg-paper-2 text-ink-2",
    error: "border-crimson/30 bg-crimson/5 text-crimson-dark",
    success: "border-emerald-200 bg-emerald-50 text-emerald-900",
    warn: "border-amber-200 bg-amber-50 text-amber-900",
  }[tone];
  return <div className={`rounded-xl border px-4 py-3 text-sm ${styles}`}>{children}</div>;
}
