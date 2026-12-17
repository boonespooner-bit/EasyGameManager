import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { isOwner } from "@/lib/admin";
import { prisma } from "@/lib/prisma";
import { createResetToken } from "@/lib/reset-tokens";

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!isOwner(session)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { email } = await req.json();
  if (typeof email !== "string" || !email.includes("@")) {
    return NextResponse.json({ error: "Valid email required" }, { status: 400 });
  }

  const normalized = email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email: normalized } });
  if (!user) {
    return NextResponse.json({ error: "No user with that email" }, { status: 404 });
  }

  const { url, expires } = await createResetToken(normalized);
  return NextResponse.json({ url, expires: expires.toISOString(), email: normalized });
}
