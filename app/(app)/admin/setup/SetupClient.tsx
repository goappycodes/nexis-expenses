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
    <form action={action} className="grid gap-2 sm:grid-cols-[2fr_1fr_1fr_1fr_auto]">
      <input name="name" className="input" placeholder="New event, e.g. Admissions Open Day" required />
      <select name="category_id" className="input" aria-label="Category" defaultValue={categories.find((c) => c.name === "Events")?.id ?? ""}>
        <option value="">Any category</option>
        {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      <input name="event_date" type="date" className="input" aria-label="Event date" />
      <input name="budget" className="input" inputMode="decimal" placeholder="Budget ₹" />
      <button className="btn" disabled={pending}>Add</button>
      {state?.error && <p className="text-sm text-crimson-dark sm:col-span-5">{state.error}</p>}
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
    description: item.description ?? "",
    default_payee: (item.default_payee ?? "") as "" | "self" | "vendor",
    budget: item.budget != null ? String(item.budget) : "",
    budget_start: item.budget_start ?? "",
    budget_end: item.budget_end ?? "",
  });
  const { pending, error, save } = useSave("categories", item.id, () => setEditing(false));
  const over = item.budget != null && spent > Number(item.budget);

  if (editing)
    return (
      <tr>
        <td colSpan={5} className="bg-paper">
          <div className="grid gap-2 sm:grid-cols-4">
            <input className="input" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} aria-label="Name" />
            <input className="input" inputMode="decimal" placeholder="Budget ₹ (blank = none)" value={v.budget} onChange={(e) => setV({ ...v, budget: e.target.value })} aria-label="Budget" />
            <input type="date" className="input" value={v.budget_start} onChange={(e) => setV({ ...v, budget_start: e.target.value })} aria-label="Budget period from" />
            <input type="date" className="input" value={v.budget_end} onChange={(e) => setV({ ...v, budget_end: e.target.value })} aria-label="Budget period to" />
            <select
              className="input"
              value={v.default_payee}
              onChange={(e) => setV({ ...v, default_payee: e.target.value as "" | "self" | "vendor" })}
              aria-label="Usually paid to"
            >
              <option value="">Usually paid to: either</option>
              <option value="vendor">Usually paid to: the vendor</option>
              <option value="self">Usually paid to: reimburse the person</option>
            </select>
            <input
              className="input sm:col-span-3"
              placeholder="What goes here (shown to heads when they pick it)"
              value={v.description}
              onChange={(e) => setV({ ...v, description: e.target.value })}
              aria-label="Description"
            />
          </div>
          {error && <p className="mt-2 text-xs text-crimson-dark">{error}</p>}
          <div className="mt-2 flex gap-2">
            <button className="btn btn-sm" disabled={pending} onClick={() => save({ ...v, default_payee: v.default_payee || null })}>{pending ? "Saving…" : "Save"}</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </td>
      </tr>
    );

  return (
    <tr className={item.active ? "" : "opacity-50"}>
      <td>
        <p className="font-medium">
          {item.name} {!item.active && <span className="text-xs font-normal text-muted">(hidden)</span>}
          {item.default_payee && (
            <span className="ml-2 rounded-full bg-paper-2 px-2 py-0.5 text-[11px] font-normal text-muted">
              {item.default_payee === "vendor" ? "Pays the vendor" : "Reimburses the person"}
            </span>
          )}
        </p>
        {item.description && <p className="max-w-[380px] text-xs text-muted">{item.description}</p>}
      </td>
      <td className="whitespace-nowrap text-xs text-muted">{item.budget_start ? `${date(item.budget_start)} – ${date(item.budget_end)}` : "All time"}</td>
      <td className="num">{item.budget != null ? money(item.budget, { short: true }) : <span className="text-muted">—</span>}</td>
      <td className={`num ${over ? "font-semibold text-crimson-dark" : ""}`}>{money(spent, { short: true })}</td>
      <td className="whitespace-nowrap text-right">
        <span className="inline-flex gap-1">
          <button className="btn btn-ghost btn-xs" onClick={() => setEditing(true)}>Edit</button>
          <button className="btn btn-ghost btn-xs" disabled={pending} onClick={() => save({ active: !item.active })}>{item.active ? "Hide" : "Show"}</button>
        </span>
        {error && <p className="text-xs text-crimson-dark">{error}</p>}
      </td>
    </tr>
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

  if (editing)
    return (
      <tr>
        <td colSpan={6} className="bg-paper">
          <div className="grid gap-2 sm:grid-cols-4">
            <input className="input" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} aria-label="Name" />
            <select className="input" value={v.category_id} onChange={(e) => setV({ ...v, category_id: e.target.value })} aria-label="Category">
              <option value="">Any category</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <input type="date" className="input" value={v.event_date} onChange={(e) => setV({ ...v, event_date: e.target.value })} aria-label="Event date" />
            <input className="input" inputMode="decimal" placeholder="Budget ₹" value={v.budget} onChange={(e) => setV({ ...v, budget: e.target.value })} aria-label="Budget" />
          </div>
          {error && <p className="mt-2 text-xs text-crimson-dark">{error}</p>}
          <div className="mt-2 flex gap-2">
            <button className="btn btn-sm" disabled={pending} onClick={() => save(v)}>{pending ? "Saving…" : "Save"}</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </td>
      </tr>
    );

  return (
    <tr className={item.active ? "" : "opacity-50"}>
      <td className="font-medium">{item.name} {!item.active && <span className="text-xs font-normal text-muted">(hidden)</span>}</td>
      <td className="whitespace-nowrap text-ink-2">{category ?? <span className="text-muted">Any</span>}</td>
      <td className="whitespace-nowrap text-xs text-muted">{item.event_date ? date(item.event_date) : "—"}</td>
      <td className="num">{item.budget != null ? money(item.budget, { short: true }) : <span className="text-muted">—</span>}</td>
      <td className="num">{money(spent, { short: true })}</td>
      <td className="whitespace-nowrap text-right">
        <span className="inline-flex gap-1">
          <button className="btn btn-ghost btn-xs" onClick={() => setEditing(true)}>Edit</button>
          <button className="btn btn-ghost btn-xs" disabled={pending} onClick={() => save({ active: !item.active })}>{item.active ? "Hide" : "Show"}</button>
        </span>
        {error && <p className="text-xs text-crimson-dark">{error}</p>}
      </td>
    </tr>
  );
}
