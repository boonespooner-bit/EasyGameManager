import type { Session } from "next-auth";

// Admins are listed in the ADMIN_EMAILS environment variable as a
// comma-separated list. Falls back to the original hardcoded owner
// so local dev and the first production deploy both work out of the box.
const DEFAULT_ADMIN_EMAIL = "boonespooner@gmail.com";

export function getAdminEmails(): string[] {
  const raw = process.env.ADMIN_EMAILS ?? "";
  const list = raw
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  if (list.length === 0) return [DEFAULT_ADMIN_EMAIL];
  return list;
}

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return getAdminEmails().includes(email.toLowerCase());
}

export function isOwner(session: Session | null | undefined): boolean {
  // Prefer the server-stamped flag when present (set by the session callback);
  // fall back to re-checking the email so callers that don't use NextAuth
  // (CLI, scripts, tests) still work.
  const flagged = (session?.user as { isAdmin?: boolean } | undefined)?.isAdmin;
  if (typeof flagged === "boolean") return flagged;
  return isAdminEmail(session?.user?.email);
}
