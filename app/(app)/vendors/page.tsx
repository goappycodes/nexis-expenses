import Link from "next/link";
import { EmptyState, PageHeader } from "@/components/ui";
import { isStaff, requireProfile } from "@/lib/auth";
import { fetchAllExpenses } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import type { Vendor } from "@/lib/types";
import { AddVendor, VendorRow } from "./VendorsClient";

export const metadata = { title: "Vendors" };

export default async function VendorsPage({ searchParams }: { searchParams: Promise<{ q?: string; hidden?: string }> }) {
  const [profile, sp] = await Promise.all([requireProfile(), searchParams]);
  const supabase = await createClient();
  let query = supabase.from("vendors").select("*").order("active", { ascending: false }).order("name");
  const term = sp.q?.trim().replace(/[%,()*\\]/g, " ").slice(0, 80);
  if (term) query = query.or(`name.ilike.%${term}%,contact_name.ilike.%${term}%,phone.ilike.%${term}%,gstin.ilike.%${term}%,upi_id.ilike.%${term}%`);
  if (!sp.hidden) query = query.eq("active", true);
  const [{ data }, expenses] = await Promise.all([query, fetchAllExpenses(supabase, { payee: undefined })]);
  const vendors = (data ?? []) as Vendor[];

  // Spend per vendor, over the expenses this user is allowed to see.
  const totals = new Map<string, { spent: number; count: number }>();
  for (const e of expenses) {
    if (!e.vendor_id || e.status === "rejected" || e.status === "withdrawn") continue;
    const t = totals.get(e.vendor_id) ?? { spent: 0, count: 0 };
    t.spent += Number(e.amount);
    t.count += 1;
    totals.set(e.vendor_id, t);
  }
  const staff = isStaff(profile);

  return (
    <>
      <PageHeader
        kicker="Directory"
        title={<>Vendors</>}
        description="Shops and suppliers NEXIS pays. Add their UPI or bank details so accounts can pay them directly."
        actions={<AddVendor />}
      />
      <form method="get" className="mb-4 flex flex-col gap-2 sm:flex-row">
        <input name="q" defaultValue={sp.q} className="input" placeholder="Search name, contact, phone, GSTIN, UPI…" />
        <label className="flex items-center gap-2 whitespace-nowrap px-2 text-sm text-muted">
          <input type="checkbox" name="hidden" value="1" defaultChecked={Boolean(sp.hidden)} className="accent-[#ef3a5d]" /> Show hidden
        </label>
        <button className="btn">Search</button>
        {(sp.q || sp.hidden) && <Link href="/vendors" className="btn btn-ghost">Clear</Link>}
      </form>
      {vendors.length ? (
        <div className="card overflow-x-auto">
          <table className="table min-w-[900px]">
            <thead>
              <tr>
                <th>Vendor ({vendors.length})</th>
                <th>Supplies</th>
                <th>Contact</th>
                <th>UPI / bank</th>
                <th className="num">{staff ? "Spent · count" : "You spent · count"}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {vendors.map((v) => {
                const t = totals.get(v.id) ?? { spent: 0, count: 0 };
                const canEdit = staff || v.created_by === profile.id;
                return <VendorRow key={v.id} vendor={v} canEdit={canEdit} canSeeBank={canEdit} spent={t.spent} count={t.count} />;
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState title={term ? "No matching vendors" : "No vendors yet"} body="Add one here, or while submitting an expense." />
      )}
    </>
  );
}
