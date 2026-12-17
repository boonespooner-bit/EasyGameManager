import { randomBytes } from "crypto";
import { prisma } from "@/lib/prisma";

// Identifier prefix so password-reset tokens can live alongside any future
// NextAuth email-magic-link tokens in the same VerificationToken table
// without colliding.
const RESET_PREFIX = "pwreset:";

const DEFAULT_TTL_HOURS = 24;

export function resetTokenIdentifier(email: string): string {
  return RESET_PREFIX + email.toLowerCase();
}

export function getBaseUrl(): string {
  // NEXTAUTH_URL is set in production; fall back to localhost for dev/CLI use.
  return process.env.NEXTAUTH_URL ?? "http://localhost:3000";
}

export function buildResetUrl(token: string): string {
  return `${getBaseUrl().replace(/\/$/, "")}/auth/reset?token=${encodeURIComponent(token)}`;
}

export async function createResetToken(
  email: string,
  ttlHours: number = DEFAULT_TTL_HOURS,
): Promise<{ token: string; expires: Date; url: string }> {
  const identifier = resetTokenIdentifier(email);
  const token = randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + ttlHours * 60 * 60 * 1000);

  // Clear any outstanding reset tokens for this email so only the latest
  // link works. Keeps the "single link out at a time" invariant clear.
  await prisma.verificationToken.deleteMany({ where: { identifier } });

  await prisma.verificationToken.create({
    data: { identifier, token, expires },
  });

  return { token, expires, url: buildResetUrl(token) };
}

export async function consumeResetToken(
  token: string,
): Promise<{ email: string } | null> {
  const row = await prisma.verificationToken.findUnique({ where: { token } });
  if (!row) return null;
  if (!row.identifier.startsWith(RESET_PREFIX)) return null;
  if (row.expires.getTime() < Date.now()) {
    // Expired — clean it up and treat as invalid.
    await prisma.verificationToken
      .delete({ where: { token } })
      .catch(() => undefined);
    return null;
  }

  await prisma.verificationToken.delete({ where: { token } });
  return { email: row.identifier.slice(RESET_PREFIX.length) };
}

export async function peekResetToken(
  token: string,
): Promise<{ email: string } | null> {
  const row = await prisma.verificationToken.findUnique({ where: { token } });
  if (!row) return null;
  if (!row.identifier.startsWith(RESET_PREFIX)) return null;
  if (row.expires.getTime() < Date.now()) return null;
  return { email: row.identifier.slice(RESET_PREFIX.length) };
}
