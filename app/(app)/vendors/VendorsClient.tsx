"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createVendor, updateVendor, type VendorInput } from "@/app/(app)/expenses/actions";
import { maskAccount, money } from "@/lib/format";
import type { Vendor } from "@/lib/types";

const FIELDS: [keyof VendorInput, string, React.InputHTMLAttributes<HTMLInputElement>?][] = [
  ["name", "Vendor / shop name *"],
  ["contact_name", "Contact person"],
  ["phone", "Phone", { inputMode: "tel" }],
  ["email", "Email", { type: "email" }],
  ["gstin", "GSTIN"],
  ["upi_id", "UPI ID"],
  ["account_holder", "Account holder name"],
  ["bank_name", "Bank"],
  ["account_number", "Account number", { inputMode: "numeric" }],
  ["ifsc", "IFSC"],
];

function VendorFields({ value, onChange }: { value: VendorInput; onChange: (v: VendorInput) => void }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {FIELDS.map(([key, placeholder, extra]) => (
        <input
          key={key}
          className="input"
          placeholder={placeholder}
          aria-label={placeholder}
          value={value[key] ?? ""}
          onChange={(e) => onChange({ ...value, [key]: e.target.value })}
          {...extra}
        />
      ))}
      <input
        className="input sm:col-span-2 lg:col-span-3"
        placeholder="Notes (what they supply, payment terms…)"
        value={value.notes ?? ""}
        onChange={(e) => onChange({ ...value, notes: e.target.value })}
      />
    </div>
  );
}

export function AddVendor() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<VendorInput>({ name: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  if (!open)
    return (
      <button className="btn btn-crimson" onClick={() => setOpen(true)}>
        Add vendor <span aria-hidden>+</span>
      </button>
    );
  return (
    <div className="card w-full p-5">
      <p className="kicker mb-4">New vendor</p>
      <VendorFields value={draft} onChange={setDraft} />
      {msg && <p className={`mt-3 text-sm ${msg.ok ? "text-emerald-700" : "text-crimson-dark"}`}>{msg.text}</p>}
      <div className="mt-4 flex gap-2">
        <button
          className="btn btn-crimson"
          disabled={pending || draft.name.trim().length < 2}
          onClick={() =>
            start(async () => {
              const res = await createVendor(draft);
              if (!res.ok) return setMsg({ ok: false, text: res.error });
              setMsg({ ok: true, text: `Added ${res.vendor.name}.` });
              setDraft({ name: "" });
              setOpen(false);
              router.refresh();
            })
          }
        >
          {pending ? "Saving…" : "Save vendor"}
        </button>
        <button className="btn btn-ghost" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </div>
  );
}

export function VendorRow({ vendor, canEdit, canSeeBank, spent, count }: { vendor: Vendor; canEdit: boolean; canSeeBank: boolean; spent: number; count: number }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<VendorInput>(() => ({
    name: vendor.name,
    contact_name: vendor.contact_name ?? "",
    phone: vendor.phone ?? "",
    email: vendor.email ?? "",
    gstin: vendor.gstin ?? "",
    upi_id: vendor.upi_id ?? "",
    account_holder: vendor.account_holder ?? "",
    bank_name: vendor.bank_name ?? "",
    account_number: vendor.account_number ?? "",
    ifsc: vendor.ifsc ?? "",
    notes: vendor.notes ?? "",
  }));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const save = (patch: Partial<VendorInput & { active: boolean }> = {}) =>
    start(async () => {
      const res = await updateVendor(vendor.id, { ...draft, ...patch });
      if (!res.ok) return setError(res.error);
      setError(null);
      setEditing(false);
      router.refresh();
    });

  return (
    <li className={`card p-5 ${vendor.active ? "" : "opacity-60"}`}>
      {editing ? (
        <>
          <VendorFields value={draft} onChange={setDraft} />
          {error && <p className="mt-3 text-sm text-crimson-dark">{error}</p>}
          <div className="mt-4 flex gap-2">
            <button className="btn btn-sm" disabled={pending} onClick={() => save()}>{pending ? "Saving…" : "Save"}</button>
            <button className="btn btn-ghost btn-sm" onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </>
      ) : (
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="display text-2xl">
              {vendor.name} {!vendor.active && <span className="text-sm text-muted">(hidden)</span>}
            </p>
            <p className="mt-1 text-sm text-muted">
              {[vendor.contact_name, vendor.phone, vendor.email, vendor.gstin && `GSTIN ${vendor.gstin}`].filter(Boolean).join(" · ") || "No contact details"}
            </p>
            <p className="mt-2 text-sm">
              {vendor.upi_id && <span className="mr-4">UPI <strong className="select-all">{vendor.upi_id}</strong></span>}
              {vendor.account_number && (
                <span>
                  A/c <strong className="select-all">{canSeeBank ? vendor.account_number : maskAccount(vendor.account_number)}</strong> · {vendor.ifsc}
                  {vendor.account_holder && ` · ${vendor.account_holder}`}
                  {vendor.bank_name && ` · ${vendor.bank_name}`}
                </span>
              )}
              {!vendor.upi_id && !vendor.account_number && <span className="text-amber-700">No payment details yet</span>}
            </p>
            {vendor.notes && <p className="mt-2 text-sm text-ink-2">{vendor.notes}</p>}
          </div>
          <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end">
            <p className="text-sm tabular-nums">
              <strong>{money(spent, { short: true })}</strong> <span className="text-muted">· {count} expense{count === 1 ? "" : "s"}</span>
            </p>
            {canEdit && (
              <div className="flex gap-1.5">
                <button className="btn btn-ghost btn-sm" onClick={() => setEditing(true)}>Edit</button>
                <button className="btn btn-ghost btn-sm" disabled={pending} onClick={() => save({ active: !vendor.active })}>
                  {vendor.active ? "Hide" : "Show"}
                </button>
              </div>
            )}
            {error && <p className="text-xs text-crimson-dark">{error}</p>}
          </div>
        </div>
      )}
    </li>
  );
}
