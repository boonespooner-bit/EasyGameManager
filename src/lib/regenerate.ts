import { prisma } from "@/lib/prisma";
import { generateGamePlan, buildSeasonHistory } from "@/lib/algorithm";
import { playedAssignments } from "@/lib/playedInnings";

export type HeldPosition = { playerId: string; inning: number; position: string };

// Pure helper: given a game's current held positions and the set of player ids
// that will be on the roster for the regenerated game, return the holds that
// should survive. A hold whose player isn't on the roster anymore is dropped
// because the algorithm couldn't satisfy it anyway.
export function survivingHeldPositions(
  existing: HeldPosition[] | null | undefined,
  rosterPlayerIds: Iterable<string>,
): HeldPosition[] {
  if (!existing || existing.length === 0) return [];
  const ids = new Set(rosterPlayerIds);
  return existing.filter((h) => ids.has(h.playerId));
}

// Regenerate the lineup for every unlocked game on the team.
// Called after any roster mutation (add/edit/delete) so unlocked games reflect
// the current roster. Locked games are untouched. Respects each game's sandlot
// settings and per-game roster exclusions/pool players.
export async function regenerateFutureGames(teamId: string) {
  const futureGames = await prisma.game.findMany({
    where: { teamId, isLocked: false },
    orderBy: { date: "asc" },
    include: { innings: true },
  });

  const lockedGames = await prisma.game.findMany({
    where: { teamId, isLocked: true },
    include: { innings: true },
  });

  const allPlayers = await prisma.player.findMany({
    where: { teamId },
    include: { ratings: true },
  });
  const rosterPlayers = allPlayers.filter((p) => !p.isPoolPlayer);

  if (rosterPlayers.length === 0) return;

  const pastAssignments = lockedGames.map((g) =>
    playedAssignments(g).map((i) => ({ playerId: i.playerId, inning: i.inning, position: i.position })),
  );

  let cumulativeHistory = pastAssignments;

  for (const game of futureGames) {
    let exclusions: { playerId: string }[] = [];
    let gamePoolPlayers: typeof rosterPlayers = [];
    try {
      exclusions = await prisma.gameExclusion.findMany({
        where: { gameId: game.id },
        select: { playerId: true },
      });
    } catch { /* table may not exist */ }
    try {
      gamePoolPlayers = await prisma.player.findMany({
        where: { poolGameId: game.id },
        include: { ratings: true },
      });
    } catch { /* column may not exist */ }

    const excludedIds = new Set(exclusions.map((e) => e.playerId));
    const availablePlayers = rosterPlayers.filter((p) => !excludedIds.has(p.id));
    const gamePlayers = [...availablePlayers, ...gamePoolPlayers];
    const gamePlayerIds = new Set(gamePlayers.map((p) => p.id));

    // Keep any held positions whose player is still on this game's roster;
    // drop the rest. A held slot for a removed player would be impossible
    // to satisfy, so the algorithm would just ignore it anyway.
    const existingHeld = game.heldPositions as HeldPosition[] | null;
    const survivingHeld = survivingHeldPositions(existingHeld, gamePlayerIds);

    const seasonHistory = buildSeasonHistory(cumulativeHistory);
    const playersWithRatings = gamePlayers.map((p) => ({
      id: p.id,
      name: p.name,
      battingOrder: p.battingOrder,
      ratings: p.ratings.map((r) => ({ position: r.position, rating: r.rating })),
    }));

    const sandlotOn = !!game.sandlotRules;

    const gameInnings = game.inningsPlanned ?? 6;
    const newAssignments = generateGamePlan(
      playersWithRatings,
      seasonHistory,
      undefined,
      survivingHeld.length > 0 ? survivingHeld : undefined,
      undefined,
      {
        disabledPositions: sandlotOn ? ((game.disabledPositions as string[] | null) ?? []) : [],
        extraOutfielder: sandlotOn ? !!game.extraOutfielder : false,
        inningsCount: gameInnings,
      },
    );

    await prisma.inningAssignment.deleteMany({ where: { gameId: game.id } });
    await prisma.inningAssignment.createMany({
      data: newAssignments.map((a) => ({
        gameId: game.id,
        playerId: a.playerId,
        inning: a.inning,
        position: a.position,
      })),
    });

    // Persist the surviving held positions so the coach's manual/AI edits
    // keep their "locked" status after this regeneration.
    try {
      await prisma.game.update({
        where: { id: game.id },
        data: { heldPositions: survivingHeld },
      });
    } catch { /* ignore */ }

    cumulativeHistory = [
      ...cumulativeHistory,
      newAssignments.map((a) => ({ playerId: a.playerId, inning: a.inning, position: a.position })),
    ];
  }
}
