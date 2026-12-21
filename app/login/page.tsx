import { AuthShell } from "@/components/AuthShell";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Sign in" };

const NOTICES: Record<string, string> = {
  inactive: "Your account has been deactivated. Contact an approver.",
  account: "That account no longer exists. Contact an approver.",
  link: "That link has expired or was already used. Ask for a new one.",
  password: "Password updated. Sign in with your new password.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string; done?: string }> }) {
  const sp = await searchParams;
  return (
    <AuthShell kicker="Team sign in" title="Welcome back" intro="Use your NEXIS Expenses account to continue.">
      <LoginForm next={sp.next} notice={NOTICES[sp.error || sp.done || ""]} />
    </AuthShell>
  );
}
