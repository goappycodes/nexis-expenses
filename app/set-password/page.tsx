import { AuthShell } from "@/components/AuthShell";
import { requireProfile } from "@/lib/auth";
import { SetPasswordForm } from "./SetPasswordForm";

export const metadata = { title: "Set password" };

export default async function SetPasswordPage() {
  const profile = await requireProfile();
  return (
    <AuthShell
      kicker="Account setup"
      title={`Hi ${profile.full_name.split(" ")[0] || "there"}`}
      intro="Choose a password for your NEXIS Expenses account."
    >
      <SetPasswordForm />
    </AuthShell>
  );
}
