// Create (or re-link) a NEXIS Expenses account and print a one-time "set your
// password" link. Use it to bootstrap the first approver; after that, invite
// people from Team in the app.
//
//   node --env-file=.env.local scripts/create-user.mjs you@nexisschool.com "Full Name" approver
//
// Roles: member | approver | accounts
import { createClient } from "@supabase/supabase-js";

const [email, name, role = "member"] = process.argv.slice(2);
if (!email || !name || !["member", "approver", "accounts"].includes(role)) {
  console.error('Usage: node --env-file=.env.local scripts/create-user.mjs <email> "<Full Name>" <member|approver|accounts>');
  process.exit(1);
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
const admin = createClient(url, key, { auth: { persistSession: false } });

const normalized = email.trim().toLowerCase();
const { data: existing } = await admin.from("profiles").select("id").eq("email", normalized).maybeSingle();
const { data, error } = await admin.auth.admin.generateLink(
  existing ? { type: "recovery", email: normalized } : { type: "invite", email: normalized, options: { data: { full_name: name } } },
);
if (error) {
  console.error(error.message);
  process.exit(1);
}
const userId = existing?.id ?? data.user.id;
await admin.from("profiles").update({ full_name: name, role, active: true }).eq("id", userId);
const type = existing ? "recovery" : "invite";
console.log(`${existing ? "Updated" : "Created"} ${normalized} as ${role}.`);
console.log(`Set-password link (single use, expires in 24h):\n${appUrl}/auth/confirm?token_hash=${data.properties.hashed_token}&type=${type}&next=/set-password`);
