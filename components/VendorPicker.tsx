"use client";

import { useState, useTransition } from "react";
import { createVendor, type VendorInput } from "@/app/(app)/expenses/actions";
import { SearchSelect } from "@/components/SearchSelect";

/** Pick an existing vendor, or add a new one inline (with payout details). */
export function VendorPicker({
  vendors: initial,
  value,
  onChange,
  required,
  label = "Vendor",
}: {
  vendors: { id: string; name: string; notes?: string | null }[];
  value: string | null;
  onChange: (id: string | null) => void;
  required?: boolean;
  label?: string;
}) {
  const [vendors, setVendors] = useState(initial);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<VendorInput>({ name: "" });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const field = (key: keyof VendorInput, placeholder: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <input
      className="input"
      placeholder={placeholder}
      value={draft[key] ?? ""}
      onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.value }))}
      {...extra}
    />
  );

  const save = () =>
    start(async () => {
      setError(null);
      const res = await createVendor(draft);
      if (!res.ok) return setError(res.error);
      setVendors((list) => [...list, { ...res.vendor, notes: draft.notes ?? null }].sort((a, b) => a.name.localeCompare(b.name)));
      onChange(res.vendor.id);
      setAdding(false);
      setDraft({ name: "" });
    });

  return (
    <div>
      <label className="label" htmlFor="vendor">
        {label} {!required && <span className="font-normal text-muted">(optional)</span>}
      </label>
      {!adding ? (
        <div className="flex gap-2">
          <SearchSelect
            id="vendor"
            className="flex-1"
            value={value ?? ""}
            onChange={(v) => onChange(v || null)}
            placeholder={required ? "Choose a vendor" : "No vendor / not applicable"}
            emptyLabel={required ? undefined : "No vendor / not applicable"}
            searchPlaceholder="Search vendors, e.g. printing, turf…"
            options={vendors.map((v) => ({ value: v.id, label: v.name, hint: v.notes ?? undefined }))}
            action={{ label: "+ Add a new vendor", onSelect: () => setAdding(true) }}
          />
          <button type="button" className="btn btn-ghost shrink-0" onClick={() => setAdding(true)}>
            + New
          </button>
        </div>
      ) : (
        <div className="space-y-3 rounded-xl border border-crimson/30 bg-crimson/[0.03] p-4">
          <p className="text-sm font-semibold">New vendor</p>
          {field("name", "Vendor / shop name *", { autoFocus: true })}
          <div className="grid gap-3 sm:grid-cols-2">
            {field("phone", "Phone", { inputMode: "tel" })}
            {field("upi_id", "UPI ID")}
            {field("account_holder", "Account holder name")}
            {field("account_number", "Account number", { inputMode: "numeric" })}
            {field("ifsc", "IFSC")}
            {field("gstin", "GSTIN (optional)")}
          </div>
          <p className="text-xs text-muted">Payment details help accounts pay the vendor directly. You can complete them later under Vendors.</p>
          {error && <p className="text-sm text-crimson-dark">{error}</p>}
          <div className="flex gap-2">
            <button type="button" className="btn btn-crimson btn-sm" disabled={pending || draft.name.trim().length < 2} onClick={save}>
              {pending ? "Saving…" : "Save vendor"}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAdding(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
