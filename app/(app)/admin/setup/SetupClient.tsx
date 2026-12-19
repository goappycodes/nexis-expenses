"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addCategory, addEvent, updateLookup } from "../actions";
import { date } from "@/lib/format";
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

export function AddEventForm() {
  const [state, action, pending] = useActionState(addEvent, null);
  return (
    <form action={action} className="flex flex-col gap-2 sm:flex-row">
      <input name="name" className="input" placeholder="Event name, e.g. NexMUN 2027" required />
      <input name="event_date" type="date" className="input sm:!w-44" aria-label="Event date" />
      <button className="btn" disabled={pending}>Add</button>
      {state?.error && <p className="text-sm text-crimson-dark">{state.error}</p>}
    </form>
  );
}

export function LookupRow({ table, item }: { table: "categories" | "events"; item: Category | EventItem }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(item.name);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (patch: Parameters<typeof updateLookup>[2]) =>
    start(async () => {
      const res = await updateLookup(table, item.id, patch);
      if (!res.ok) setError(res.error ?? "Failed");
      else {
        setError(null);
        setEditing(false);
        router.refresh();
      }
    });

  return (
    <li className={`flex flex-wrap items-center justify-between gap-2 py-2.5 ${item.active ? "" : "opacity-50"}`}>
      {editing ? (
        <input className="input !min-h-8 flex-1 !py-1" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      ) : (
        <span className="text-sm">
          {item.name}
          {"event_date" in item && item.event_date && <span className="ml-2 text-xs text-muted">{date(item.event_date)}</span>}
          {!item.active && <span className="ml-2 text-xs text-muted">(hidden)</span>}
        </span>
      )}
      <span className="flex gap-1.5">
        {editing ? (
          <>
            <button className="btn btn-sm" disabled={pending} onClick={() => run({ name })}>Save</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setEditing(false)}>Cancel</button>
          </>
        ) : (
          <>
            <button className="btn btn-ghost btn-sm" onClick={() => setEditing(true)}>Rename</button>
            <button className="btn btn-ghost btn-sm" disabled={pending} onClick={() => run({ active: !item.active })}>
              {item.active ? "Hide" : "Show"}
            </button>
          </>
        )}
      </span>
      {error && <span className="w-full text-xs text-crimson-dark">{error}</span>}
    </li>
  );
}
