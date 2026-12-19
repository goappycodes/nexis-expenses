import { AuthShell } from "@/components/AuthShell";
import { ForgotForm } from "./ForgotForm";

export const metadata = { title: "Reset password" };

export default function ForgotPage() {
  return (
    <AuthShell kicker="Password reset" title="Forgot your password?" intro="We'll email you a link to choose a new one.">
      <ForgotForm />
    </AuthShell>
  );
}
