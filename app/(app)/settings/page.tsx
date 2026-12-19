import { PageHeader } from "@/components/ui";
import { requireProfile } from "@/lib/auth";
import { ROLE_LABEL } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { PayoutDetails } from "@/lib/types";
import { PasswordForm, PayoutForm, ProfileForm } from "./forms";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const profile = await requireProfile();
  const supabase = await createClient();
  const { data: payout } = await supabase.from("payout_details").select("*").eq("user_id", profile.id).maybeSingle();

  return (
    <>
      <PageHeader
        kicker={`Account · ${ROLE_LABEL[profile.role]}`}
        title={<>Payout <span className="serif-em text-crimson">details</span></>}
        description="Where accounts should send your reimbursements."
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <section className="card p-6 sm:p-8">
          <PayoutForm payout={payout as PayoutDetails | null} />
        </section>
        <div className="space-y-6">
          <section className="card p-6">
            <p className="kicker mb-4">Profile</p>
            <ProfileForm profile={profile} />
          </section>
          <section className="card p-6">
            <p className="kicker mb-4">Password</p>
            <PasswordForm />
          </section>
        </div>
      </div>
    </>
  );
}
