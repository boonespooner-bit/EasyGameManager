import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { askAiForLineup, type AiGameContext } from "@/lib/ai-lineup";
import type { PlayerWithRatings } from "@/types";

const DAILY_LIMIT_PER_TEAM = 20;

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ teamId: string; gameId: string }> },
) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { teamId, gameId } = await params;
  const userId = (session.user as { id: string }).id;
  const member = await prisma.teamMember.findUnique({
    where: { userId_teamId: { userId, teamId } },
  });
  if (!member || member.role === "viewer") {
    return NextResponse.json({ error: "No permission" }, { status: 403 });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "AI not configured. Ask your admin to set ANTHROPIC_API_KEY." },
      { status: 503 },
    );
  }

  const { message } = await req.json();
  if (typeof message !== "string" || message.trim().length === 0) {
    return NextResponse.json({ error: "Message required" }, { status: 400 });
  }
  if (message.length > 2000) {
    return NextResponse.json({ error: "Message too long (max 2000 chars)" }, { status: 400 });
  }

  // Rate limit: 20 requests per team per rolling 24h.
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const recentCount = await prisma.aiRequestLog.count({
    where: { teamId, createdAt: { gte: since } },
  });
  if (recentCount >= DAILY_LIMIT_PER_TEAM) {
    return NextResponse.json(
      {
        error: `Your team has used all ${DAILY_LIMIT_PER_TEAM} AI requests in the last 24 hours. Try again later.`,
      },
      { status: 429 },
    );
  }

  const game = await prisma.game.findUnique({
    where: { id: gameId },
    include: { innings: true },
  });
  if (!game || game.teamId !== teamId) {
    return NextResponse.json({ error: "Game not found" }, { status: 404 });
  }
  if (game.isLocked) {
    return NextResponse.json({ error: "Game is locked" }, { status: 400 });
  }

  // Build roster: team players (minus exclusions) + any pool players for this game.
  const [exclusions, teamPlayers, poolPlayers] = await Promise.all([
    prisma.gameExclusion.findMany({ where: { gameId }, select: { playerId: true } }),
    prisma.player.findMany({ where: { teamId, isPoolPlayer: false }, include: { ratings: true } }),
    prisma.player.findMany({ where: { poolGameId: gameId }, include: { ratings: true } }),
  ]);
  const excludedIds = new Set(exclusions.map((e) => e.playerId));
  const roster = [...teamPlayers.filter((p) => !excludedIds.has(p.id)), ...poolPlayers];

  if (roster.length === 0) {
    return NextResponse.json({ error: "No players available for this game" }, { status: 400 });
  }

  const playersWithRatings: PlayerWithRatings[] = roster.map((p) => ({
    id: p.id,
    name: p.name,
    battingOrder: p.battingOrder,
    ratings: p.ratings.map((r) => ({ position: r.position, rating: r.rating })),
  }));

  const sandlotOn = !!game.sandlotRules;
  const context: AiGameContext = {
    inningsCount: game.inningsPlanned ?? 6,
    extraOutfielder: sandlotOn && !!game.extraOutfielder,
    disabledPositions: sandlotOn ? ((game.disabledPositions as string[] | null) ?? []) : [],
    heldPositions:
      (game.heldPositions as { playerId: string; inning: number; position: string }[] | null) ?? [],
    players: roster.map((p) => ({
      id: p.id,
      firstName: p.firstName || p.name.split(" ")[0] || p.name,
      battingOrder: p.battingOrder,
      ratings: p.ratings.map((r) => ({ position: r.position, rating: r.rating })),
    })),
    currentGrid: game.innings.map((a) => ({
      playerId: a.playerId,
      firstName:
        roster.find((p) => p.id === a.playerId)?.firstName ||
        roster.find((p) => p.id === a.playerId)?.name.split(" ")[0] ||
        a.playerId,
      inning: a.inning,
      position: a.position,
    })),
  };

  try {
    const model = process.env.ANTHROPIC_MODEL || undefined;
    const result = await askAiForLineup(context, playersWithRatings, message, apiKey, model);

    // Log the successful request for rate-limit accounting. Failed calls
    // (API errors, validation give-up) don't count against the quota.
    await prisma.aiRequestLog.create({
      data: { teamId, userId },
    });

    return NextResponse.json({
      proposedGrid: result.proposedGrid,
      explanation: result.explanation,
      warnings: result.warnings,
      attempts: result.attempts,
      rateLimitRemaining: DAILY_LIMIT_PER_TEAM - recentCount - 1,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "AI request failed";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
