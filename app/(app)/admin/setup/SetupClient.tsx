"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addCategory, addEvent, updateLookup } from "../actions";
import { date, money } from "@/lib/format";
import type { Category, EventItem } from "@/lib/types";

export function AddCategoryForm() {
  const [state, action, pending] = useActionState(addCategory, null);
  return (
    <form action={action} className="flex flex-col gap-2 sm:flex-row">
      <input name="name" className="input" placeholder="New category" required />
      <button className="btn" disabled={pending}>Add</button>
      {state?.error && <p className="text-sm text-crimson-dark">{state.error}</p>}
    </form>
  );
}

export function AddEventForm({ categories }: { categories: Category[] }) {
  const [state, action, pending] = useActionState(addEvent, null);
  return (
    <form action={action} className="grid gap-2 sm:grid-cols-2">
      <input name="name" className="input sm:col-span-2" placeholder="Event name, e.g. Admissions Open Day" required />
      <select name="category_id" className="input" aria-label="Category" defaultValue={categories.find((c) => c.name === "Events")?.id ?? ""}>
        <option value="">Any category</option>
        {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      <input name="event_date" type="date" className="input" aria-label="Event date" />
      <input name="budget" className="input" inputMode="decimal" placeholder="Budget ₹ (optional)" />
      <button className="btn" disabled={pending}>Add event</button>
      {state?.error && <p className="text-sm text-crimson-dark sm:col-span-2">{state.error}</p>}
    </form>
  );
}

function useSave(table: "categories" | "events", id: string, onDone: () => void) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const save = (patch: Parameters<typeof updateLookup>[2]) =>
    start(async () => {
      const res = await updateLookup(table, id, patch);
      if (!res.ok) setError(res.error ?? "Failed");
      else {
        setError(null);
        onDone();
        router.refresh();
      }
    });
  return { pending, error, save };
}

export function CategoryRow({ item, spent }: { item: Category; spent: number }) {
  const [editing, setEditing] = useState(false);
  const [v, setV] = useState({
    name: item.name,
    budget: item.budget != null ? String(item.budget) : "",
    budget_start: item.budget_start ?? "",
    budget_end: item.budget_end ?? "",
  });
  const { pending, error, save } = useSave("categories", item.id, () => setEditing(false));
  const pct = item.budget ? Math.min(100, (spent / Number(item.budget)) * 100) : 0;

  return (
    <li className={`py-4 ${item.active ? "" : "opacity-50"}`}>
      {editing ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-xs text-muted sm:col-span-2">Name<input className="input mt-1" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></label>
          <label className="text-xs text-muted sm:col-span-2">Budget ₹ (blank = no budget)<input className="input mt-1" inputMode="decimal" value={v.budget} onChange={(e) => setV({ ...v, budget: e.target.value })} /></label>
          <label className="text-xs text-muted">Period from<input type="date" className="input mt-1" value={v.budget_start} onChange={(e) => setV({ ...v, budget_start: e.target.value })} /></label>
          <label className="text-xs text-muted">to<input type="date" className="input mt-1" value={v.budget_end} onChange={(e) => setV({ ...v, budget_end: e.target.value })} /></label>
          <div className="flex gap-2 sm:col-span-2">
            <button className="btn btn-sm" disabled={pending} onClick={() => save(v)}>{pending ? "Saving…" : "Save"}</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="font-medium">{item.name} {!item.active && <span className="text-xs text-muted">(hidden)</span>}</p>
            <p className="mt-0.5 text-xs text-muted">
              {item.budget != null ? (
                <>Budget <strong className="text-ink">{money(item.budget, { short: true })}</strong> · {date(item.budget_start)} – {date(item.budget_end)} · spent {money(spent, { short: true })}</>
              ) : (
                <>No budget set · spent {money(spent, { short: true })} in period</>
              )}
            </p>
            {item.budget != null && (
              <div className="mt-2 h-1.5 w-full max-w-xs rounded-full bg-paper-2">
                <div className={`h-1.5 rounded-full ${spent > Number(item.budget) ? "bg-crimson-dark" : "bg-crimson"}`} style={{ width: `${Math.max(1, pct)}%` }} />
              </div>
            )}
          </div>
          <span className="flex gap-1.5">
            <button className="btn btn-ghost btn-sm" onClick={() => setEditing(true)}>Edit</button>
            <button className="btn btn-ghost btn-sm" disabled={pending} onClick={() => save({ active: !item.active })}>{item.active ? "Hide" : "Show"}</button>
          </span>
        </div>
      )}
      {error && <p className="mt-1 text-xs text-crimson-dark">{error}</p>}
    </li>
  );
}

export function EventRow({ item, categories, spent }: { item: EventItem; categories: Category[]; spent: number }) {
  const [editing, setEditing] = useState(false);
  const [v, setV] = useState({
    name: item.name,
    category_id: item.category_id ?? "",
    event_date: item.event_date ?? "",
    budget: item.budget != null ? String(item.budget) : "",
  });
  const { pending, error, save } = useSave("events", item.id, () => setEditing(false));
  const category = categories.find((c) => c.id === item.category_id)?.name;

  return (
    <li className={`py-4 ${item.active ? "" : "opacity-50"}`}>
      {editing ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <input className="input sm:col-span-2" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} aria-label="Name" />
          <select className="input" value={v.category_id} onChange={(e) => setV({ ...v, category_id: e.target.value })} aria-label="Category">
            <option value="">Any category</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <input type="date" className="input" value={v.event_date} onChange={(e) => setV({ ...v, event_date: e.target.value })} aria-label="Event date" />
          <input className="input" inputMode="decimal" placeholder="Budget ₹" value={v.budget} onChange={(e) => setV({ ...v, budget: e.target.value })} aria-label="Budget" />
          <div className="flex gap-2">
            <button className="btn btn-sm" disabled={pending} onClick={() => save(v)}>{pending ? "Saving…" : "Save"}</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-medium">{item.name} {!item.active && <span className="text-xs text-muted">(hidden)</span>}</p>
            <p className="mt-0.5 text-xs text-muted">
              {[category ?? "Any category", item.event_date && date(item.event_date)].filter(Boolean).join(" · ")} ·{" "}
              {item.budget != null ? <>budget <strong className="text-ink">{money(item.budget, { short: true })}</strong>, spent {money(spent, { short: true })}</> : <>spent {money(spent, { short: true })}</>}
            </p>
          </div>
          <span className="flex gap-1.5">
            <button className="btn btn-ghost btn-sm" onClick={() => setEditing(true)}>Edit</button>
            <button className="btn btn-ghost btn-sm" disabled={pending} onClick={() => save({ active: !item.active })}>{item.active ? "Hide" : "Show"}</button>
          </span>
        </div>
      )}
      {error && <p className="mt-1 text-xs text-crimson-dark">{error}</p>}
    </li>
  );
}
