"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";

export type SearchOption = { value: string; label: string; hint?: string };

/**
 * Searchable single-select. Type to filter, arrow keys + Enter to pick, Esc to close.
 * Works controlled (value + onChange) or inside a plain GET/POST form (name + defaultValue),
 * where it submits through a hidden input.
 */
export function SearchSelect({
  options,
  value: controlled,
  defaultValue = "",
  onChange,
  name,
  id,
  placeholder = "Choose…",
  emptyLabel,
  searchPlaceholder = "Type to search…",
  action,
  className = "",
  "aria-label": ariaLabel,
}: {
  options: SearchOption[];
  value?: string | null;
  defaultValue?: string;
  onChange?: (value: string) => void;
  name?: string;
  id?: string;
  placeholder?: string;
  /** Adds a first option with value "" (e.g. "All vendors", "No vendor"). */
  emptyLabel?: string;
  searchPlaceholder?: string;
  /** Extra row pinned under the list, e.g. "+ Add a new vendor". */
  action?: { label: string; onSelect: () => void };
  className?: string;
  "aria-label"?: string;
}) {
  const [inner, setInner] = useState(defaultValue);
  const value = controlled !== undefined ? (controlled ?? "") : inner;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const listId = useId();

  const all = useMemo(() => (emptyLabel !== undefined ? [{ value: "", label: emptyLabel }, ...options] : options), [options, emptyLabel]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return all;
    const words = q.split(/\s+/);
    return all.filter((o) => {
      const text = `${o.label} ${o.hint ?? ""}`.toLowerCase();
      return words.every((w) => text.includes(w));
    });
  }, [all, query]);
  const rows = filtered.length + (action ? 1 : 0);
  const selected = all.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  useEffect(() => {
    if (open) {
      search.current?.focus();
      const i = filtered.findIndex((o) => o.value === value);
      setActive(i >= 0 ? i : 0);
    }
    // Only when opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const pick = (v: string) => {
    if (controlled === undefined) setInner(v);
    onChange?.(v);
    setOpen(false);
    setQuery("");
  };
  const choose = (i: number) => {
    if (i < filtered.length) pick(filtered[i]!.value);
    else if (action) {
      setOpen(false);
      setQuery("");
      action.onSelect();
    }
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, rows - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (rows) choose(active);
    } else if (e.key === "Escape" || e.key === "Tab") {
      setOpen(false);
      setQuery("");
    }
  };

  return (
    <div ref={root} className={`relative ${className}`}>
      {name && <input type="hidden" name={name} value={value} />}
      <button
        type="button"
        id={id}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        className="input flex items-center justify-between gap-2 text-left"
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (!open && (e.key === "ArrowDown" || (e.key.length === 1 && !e.metaKey && !e.ctrlKey))) {
            if (e.key.length === 1) setQuery(e.key);
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        <span className={`truncate ${selected && selected.value !== "" ? "" : "text-muted"}`}>{selected?.label ?? placeholder}</span>
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden className="shrink-0 text-muted">
          <path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </button>

      {open && (
        <div className="absolute left-0 z-30 mt-1 w-full min-w-[280px] overflow-hidden rounded-[10px] border border-line bg-white shadow-lg">
          <div className="border-b border-line-soft p-1.5">
            <input
              ref={search}
              role="combobox"
              aria-expanded
              aria-controls={listId}
              aria-activedescendant={rows ? `${listId}-${active}` : undefined}
              className="w-full rounded-md bg-paper px-2.5 py-1.5 text-sm outline-none placeholder:text-muted"
              placeholder={searchPlaceholder}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={onKey}
            />
          </div>
          <ul ref={list} id={listId} role="listbox" className="max-h-72 overflow-y-auto overflow-x-hidden py-1 text-sm">
            {filtered.map((o, i) => (
              <li
                key={o.value || "__empty"}
                id={`${listId}-${i}`}
                data-index={i}
                role="option"
                aria-selected={o.value === value}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(o.value)}
                className={`cursor-pointer px-3 py-1.5 ${i === active ? "bg-paper-2" : ""} ${
                  o.value === value ? "font-semibold" : ""
                } ${o.value === "" ? "text-muted" : ""}`}
              >
                <span className="block truncate">{o.label}</span>
                {o.hint && <span className="block truncate text-xs font-normal text-muted">{o.hint}</span>}
              </li>
            ))}
            {!filtered.length && <li className="px-3 py-2 text-muted">No matches for “{query}”</li>}
            {action && (
              <li
                id={`${listId}-${filtered.length}`}
                data-index={filtered.length}
                role="option"
                aria-selected={false}
                onMouseEnter={() => setActive(filtered.length)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(filtered.length)}
                className={`cursor-pointer border-t border-line-soft px-3 py-1.5 font-medium text-crimson ${active === filtered.length ? "bg-paper-2" : ""}`}
              >
                {action.label}
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
