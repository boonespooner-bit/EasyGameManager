import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { consumeResetToken, peekResetToken } from "@/lib/reset-tokens";

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token");
  if (!token) return NextResponse.json({ valid: false }, { status: 400 });
  const row = await peekResetToken(token);
  if (!row) return NextResponse.json({ valid: false }, { status: 200 });
  return NextResponse.json({ valid: true, email: row.email });
}

export async function POST(req: NextRequest) {
  const { token, password } = await req.json();
  if (typeof token !== "string" || typeof password !== "string") {
    return NextResponse.json({ error: "Missing token or password" }, { status: 400 });
  }
  if (password.length < 8) {
    return NextResponse.json(
      { error: "Password must be at least 8 characters" },
      { status: 400 },
    );
  }

  const row = await consumeResetToken(token);
  if (!row) {
    return NextResponse.json(
      { error: "This link is invalid or has expired. Ask your admin for a new one." },
      { status: 400 },
    );
  }

  const user = await prisma.user.findUnique({ where: { email: row.email } });
  if (!user) {
    return NextResponse.json(
      { error: "No account exists for this email." },
      { status: 404 },
    );
  }

  const hashed = await bcrypt.hash(password, 12);
  await prisma.user.update({
    where: { id: user.id },
    data: { hashedPassword: hashed },
  });

  return NextResponse.json({ ok: true, email: user.email });
}
