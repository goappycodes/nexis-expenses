"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import { ACCEPT, MAX_FILES, prepareFile, safeStorageName } from "@/lib/compress";
import { fileSize } from "@/lib/format";
import { saveExpense, removeAttachment, type AttachmentInput } from "@/app/(app)/expenses/actions";
import { SearchSelect } from "@/components/SearchSelect";
import { VendorPicker } from "@/components/VendorPicker";

const PETTY_LIMIT = 15000;
import type { Attachment, Category, EventItem, Payee, SpendMethod } from "@/lib/types";

type Initial = {
  id: string;
  title: string;
  description: string;
  expense_date: string;
  amount: string;
  payee: Payee;
  payment_method: SpendMethod | null;
  vendor_id: string | null;
  category_id: string;
  event_id: string | null;
};

type Pending = { key: string; file: File };

export function ExpenseForm({
  mode,
  userId,
  initial,
  categories,
  events,
  vendors,
  existingAttachments = [],
  today,
  submitLabel,
}: {
  mode: "create" | "update";
  userId: string;
  initial: Initial;
  categories: Category[];
  events: EventItem[];
  vendors: { id: string; name: string; notes?: string | null }[];
  existingAttachments?: Attachment[];
  today: string;
  submitLabel?: string;
}) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [values, setValues] = useState(initial);
  const [linked, setLinked] = useState(Boolean(initial.event_id));
  const [files, setFiles] = useState<Pending[]>([]);
  const [existing, setExisting] = useState(existingAttachments);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const busy = Boolean(progress) || isPending;

  const visibleEvents = events.filter((ev) => !ev.category_id || ev.category_id === values.category_id);
  const set = <K extends keyof Initial>(key: K, value: Initial[K]) => setValues((v) => ({ ...v, [key]: value }));

  function addFiles(list: FileList | File[]) {
    const incoming = Array.from(list);
    setFiles((current) => {
      const room = MAX_FILES - current.length - existing.length;
      if (incoming.length > room) setError(`You can attach up to ${MAX_FILES} files.`);
      return [...current, ...incoming.slice(0, Math.max(0, room)).map((file) => ({ key: crypto.randomUUID(), file }))];
    });
  }

  async function deleteExisting(att: Attachment) {
    if (!confirm(`Remove “${att.file_name}”?`)) return;
    const res = await removeAttachment(att.id, values.id);
    if (!res.ok) setError(res.error);
    else setExisting((list) => list.filter((a) => a.id !== att.id));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!values.category_id) return setError("Choose a category.");
    if (values.payee === "self" && !values.payment_method) return setError("Choose whether you paid by UPI or cash.");
    if (values.payee === "vendor" && !values.vendor_id) return setError("Choose or add the vendor to be paid.");
    if (linked && !values.event_id) return setError("Choose the event, or switch “Linked to an event” off.");

    const supabase = createClient();
    const uploaded: AttachmentInput[] = [];
    try {
      for (let i = 0; i < files.length; i++) {
        const { file } = files[i]!;
        setProgress(`Compressing ${i + 1} of ${files.length}…`);
        const prepared = await prepareFile(file);
        setProgress(`Uploading ${i + 1} of ${files.length}…`);
        const path = `${userId}/${values.id}/${Date.now()}-${i}-${safeStorageName(prepared.name)}`;
        const { error: upErr } = await supabase.storage
          .from("receipts")
          .upload(path, prepared.file, { contentType: prepared.type, upsert: false });
        if (upErr) throw new Error(`Couldn't upload “${file.name}”: ${upErr.message}`);
        uploaded.push({ storage_path: path, file_name: prepared.name, mime_type: prepared.type, size_bytes: prepared.size });
      }
    } catch (err) {
      setProgress(null);
      return setError(err instanceof Error ? err.message : "Upload failed.");
    }

    setProgress(mode === "create" ? "Submitting…" : "Saving…");
    startTransition(async () => {
      const res = await saveExpense({ ...values, event_id: linked ? values.event_id : null, attachments: uploaded }, mode);
      setProgress(null);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      router.push(`/expenses/${values.id}?${mode === "create" ? "created" : "saved"}=1`);
      router.refresh();
    });
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4 lg:grid-cols-[1fr_300px]">
      <div className="card space-y-4 p-5">
        <div>
          <label className="label" htmlFor="title">What was the expense?</label>
          <input
            id="title"
            className="input"
            required
            minLength={2}
            maxLength={200}
            value={values.title}
            onChange={(e) => set("title", e.target.value)}
            placeholder="e.g. Printing of event posters"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="amount">Amount (₹)</label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted">₹</span>
              <input
                id="amount"
                className="input pl-8 tabular-nums"
                required
                inputMode="decimal"
                value={values.amount}
                onChange={(e) => set("amount", e.target.value.replace(/[^\d.,]/g, ""))}
                placeholder="0.00"
              />
            </div>
            {Number(values.amount.replace(/,/g, "")) > PETTY_LIMIT && (
              <p className="hint text-amber-700">
                This app is for petty expenses. Bigger spends usually go through Ritesh or Aman first; you can still submit it here.
              </p>
            )}
          </div>
          <div>
            <label className="label" htmlFor="expense_date">Expense date</label>
            <input
              id="expense_date"
              type="date"
              className="input"
              required
              max={today}
              value={values.expense_date}
              onChange={(e) => set("expense_date", e.target.value)}
            />
          </div>
        </div>

        <div>
          <label className="label" htmlFor="category">Category</label>
          <SearchSelect
            id="category"
            value={values.category_id}
            placeholder="Choose a category"
            searchPlaceholder="Search categories…"
            options={categories.map((c) => ({ value: c.id, label: c.name }))}
            onChange={(category_id) => {
              setValues((v) => {
                const ev = events.find((x) => x.id === v.event_id);
                const keepEvent = ev && (!ev.category_id || ev.category_id === category_id);
                // Some categories (e.g. Repair and Maintenance) are usually paid to the vendor: preselect it.
                const payee = categories.find((c) => c.id === category_id)?.default_payee ?? v.payee;
                return { ...v, category_id, payee, event_id: keepEvent ? v.event_id : null };
              });
            }}
          />
          {categories.find((c) => c.id === values.category_id)?.description && (
            <p className="hint">{categories.find((c) => c.id === values.category_id)!.description}</p>
          )}
        </div>

        <fieldset>
          <legend className="label">Who should accounts pay?</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {([
              ["self", "Reimburse me", "I paid from my own pocket"],
              ["vendor", "Pay the vendor", "The bill is still to be paid"],
            ] as const).map(([value, label, hint]) => (
              <label
                key={value}
                className={`cursor-pointer rounded-[10px] border px-4 py-3 transition ${
                  values.payee === value ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-ink/40"
                }`}
              >
                <input type="radio" name="payee" value={value} className="sr-only" checked={values.payee === value} onChange={() => set("payee", value)} />
                <span className="block text-sm font-semibold">{label}</span>
                <span className={`text-xs ${values.payee === value ? "text-white/60" : "text-muted"}`}>{hint}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          {values.payee === "self" && (
            <fieldset>
              <legend className="label">You paid using</legend>
              <div className="grid grid-cols-2 gap-2">
                {(["upi", "cash"] as const).map((m) => (
                  <label
                    key={m}
                    className={`flex cursor-pointer items-center justify-center gap-2 rounded-[10px] border px-3 py-2.5 text-sm transition ${
                      values.payment_method === m ? "border-ink bg-ink text-white" : "border-line bg-white hover:border-ink/40"
                    }`}
                  >
                    <input type="radio" name="payment_method" value={m} className="sr-only" checked={values.payment_method === m} onChange={() => set("payment_method", m)} />
                    {m === "upi" ? "UPI" : "Cash"}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <div className={values.payee === "vendor" ? "sm:col-span-2" : ""}>
            <VendorPicker
              vendors={vendors}
              value={values.vendor_id}
              onChange={(id) => set("vendor_id", id)}
              required={values.payee === "vendor"}
              label={values.payee === "vendor" ? "Vendor to pay" : "Vendor"}
            />
          </div>
        </div>

        <div className="rounded-xl border border-line bg-paper p-4">
          <label className="flex cursor-pointer items-center justify-between gap-4">
            <span>
              <span className="block text-sm font-semibold">Linked to an event?</span>
              <span className="text-xs text-muted">Turn on if this was spent for a specific event.</span>
            </span>
            <span className="relative inline-flex">
              <input type="checkbox" className="peer sr-only" checked={linked} onChange={(e) => setLinked(e.target.checked)} />
              <span className="h-6 w-11 rounded-full bg-ink/15 transition peer-checked:bg-crimson" />
              <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition peer-checked:translate-x-5" />
            </span>
          </label>
          {linked && (
            <div className="mt-4">
              <SearchSelect
                aria-label="Event"
                value={values.event_id ?? ""}
                onChange={(v) => set("event_id", v || null)}
                placeholder="Choose the event"
                searchPlaceholder="Search events…"
                options={visibleEvents.map((ev) => ({ value: ev.id, label: ev.name, hint: ev.event_date ?? undefined }))}
              />
              {!visibleEvents.length && <p className="hint">No events yet — ask an approver to add one under Categories &amp; events.</p>}
            </div>
          )}
        </div>

        <div>
          <label className="label" htmlFor="description">Details <span className="font-normal text-muted">(optional)</span></label>
          <textarea
            id="description"
            className="input"
            maxLength={4000}
            value={values.description}
            onChange={(e) => set("description", e.target.value)}
            placeholder="Vendor, purpose, who it was for — anything that helps approval."
          />
        </div>
      </div>

      <div className="space-y-4">
        <div className="card p-5">
          <p className="label">Bills &amp; receipts</p>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              addFiles(e.dataTransfer.files);
            }}
            onClick={() => fileInput.current?.click()}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-4 py-8 text-center transition ${
              dragging ? "border-crimson bg-crimson/5" : "border-ink/20 hover:border-ink/50"
            }`}
          >
            <span className="display text-xl">Add files</span>
            <span className="mt-1 text-xs text-muted">Drop here or tap to choose. Photos are compressed automatically.</span>
            <input
              ref={fileInput}
              type="file"
              multiple
              accept={ACCEPT}
              className="hidden"
              onChange={(e) => {
                if (e.target.files) addFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </div>

          {(existing.length > 0 || files.length > 0) && (
            <ul className="mt-4 space-y-2">
              {existing.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-2 rounded-lg bg-paper px-3 py-2 text-sm">
                  <span className="min-w-0 truncate">{a.file_name}</span>
                  <span className="flex shrink-0 items-center gap-2 text-xs text-muted">
                    {fileSize(a.size_bytes)}
                    <button type="button" onClick={() => deleteExisting(a)} className="text-crimson hover:underline">Remove</button>
                  </span>
                </li>
              ))}
              {files.map((p) => (
                <li key={p.key} className="flex items-center justify-between gap-2 rounded-lg bg-paper px-3 py-2 text-sm">
                  <span className="min-w-0 truncate">{p.file.name}</span>
                  <span className="flex shrink-0 items-center gap-2 text-xs text-muted">
                    {fileSize(p.file.size)}
                    <button type="button" onClick={() => setFiles((f) => f.filter((x) => x.key !== p.key))} className="text-crimson hover:underline">
                      Remove
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="hint">Images are resized &amp; compressed before upload. PDFs and documents up to 5 MB.</p>
        </div>

        {error && <p className="rounded-xl border border-crimson/30 bg-crimson/5 px-4 py-3 text-sm text-crimson-dark">{error}</p>}

        <button type="submit" disabled={busy} className="btn btn-crimson w-full py-3 text-[15px]">
          {progress ?? submitLabel ?? (mode === "create" ? "Submit for approval" : "Save changes")} {!busy && <span aria-hidden>→</span>}
        </button>
        <button type="button" onClick={() => router.back()} className="btn btn-ghost w-full" disabled={busy}>
          Cancel
        </button>
      </div>
    </form>
  );
}
