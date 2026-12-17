#!/usr/bin/env node
// Prints a password-reset link for the given email. Fallback for when no
// admin can log in to use the admin-view reset button.
//
// Usage:
//   npm run reset-link -- someone@example.com
//   npx tsx scripts/reset-link.mjs someone@example.com
//
// Requires DATABASE_URL and NEXTAUTH_URL to be set in the environment
// (the same ones the running app uses).

import { randomBytes } from "node:crypto";
import { PrismaClient } from "../src/generated/prisma/index.js";

const RESET_PREFIX = "pwreset:";
const TTL_HOURS = 24;

const email = (process.argv[2] ?? "").trim().toLowerCase();
if (!email || !email.includes("@")) {
  console.error("Usage: npm run reset-link -- <email>");
  process.exit(1);
}

const baseUrl = (process.env.NEXTAUTH_URL ?? "http://localhost:3000").replace(/\/$/, "");

const prisma = new PrismaClient();
try {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    console.error(`No user with email ${email}`);
    process.exit(2);
  }

  const identifier = RESET_PREFIX + email;
  const token = randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + TTL_HOURS * 60 * 60 * 1000);

  await prisma.verificationToken.deleteMany({ where: { identifier } });
  await prisma.verificationToken.create({
    data: { identifier, token, expires },
  });

  const url = `${baseUrl}/auth/reset?token=${encodeURIComponent(token)}`;
  console.log();
  console.log(`Reset link for ${email}:`);
  console.log(url);
  console.log();
  console.log(`Expires: ${expires.toISOString()}`);
} finally {
  await prisma.$disconnect();
}
