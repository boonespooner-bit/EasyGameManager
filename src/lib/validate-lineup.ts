import type { GameAssignment, PlayerWithRatings } from "@/types";
import { activePositionsFor } from "@/types";

export type ValidationError = {
  rule: string;
  message: string;
  playerId?: string;
  inning?: number;
  position?: string;
};

export type ValidateOptions = {
  inningsCount: number;
  extraOutfielder?: boolean;
  disabledPositions?: string[];
  heldPositions?: { playerId: string; inning: number; position: string }[];
};

// Run all hard-rule checks on a proposed lineup grid. Returns [] if the grid
// is valid. Each failure is reported as a ValidationError the AI (or the UI)
// can use to understand what's wrong.
//
// Rules enforced:
// 1. Every active position is filled every inning (no empty slots, no duplicates).
// 2. Every player has exactly one assignment per inning.
// 3. Nobody sits more than 2 innings total.
// 4. Nobody sits 2 innings in a row.
// 5. Nobody plays a position they are rated 0 for.
// 6. Everyone plays at least one infield inning (unless they only have a C or
//    only-outfield skill set — in which case the rule is relaxed for them).
// 7. All held positions are honored.
export function validateLineup(
  assignments: GameAssignment[],
  players: PlayerWithRatings[],
  options: ValidateOptions,
): ValidationError[] {
  const errors: ValidationError[] = [];
  const {
    inningsCount,
    extraOutfielder = false,
    disabledPositions = [],
    heldPositions = [],
  } = options;

  const activePositions = activePositionsFor(extraOutfielder, disabledPositions);
  const activeSet = new Set<string>(activePositions);
  const innings = Array.from({ length: inningsCount }, (_, i) => i + 1);
  const playerById = new Map(players.map((p) => [p.id, p]));
  const playerIds = new Set(players.map((p) => p.id));

  // Index assignments: (playerId, inning) and (position, inning) lookups.
  const byPlayerInning = new Map<string, GameAssignment>();
  const byPositionInning = new Map<string, GameAssignment[]>();
  for (const a of assignments) {
    const pk = `${a.playerId}:${a.inning}`;
    if (byPlayerInning.has(pk)) {
      errors.push({
        rule: "one-slot-per-player-per-inning",
        message: `${playerById.get(a.playerId)?.name ?? a.playerId} is assigned to two slots in inning ${a.inning}`,
        playerId: a.playerId,
        inning: a.inning,
      });
    } else {
      byPlayerInning.set(pk, a);
    }
    const ik = `${a.position}:${a.inning}`;
    if (!byPositionInning.has(ik)) byPositionInning.set(ik, []);
    byPositionInning.get(ik)!.push(a);
  }

  // Rule 1: every active position filled every inning; no duplicates on the field.
  for (const inning of innings) {
    for (const pos of activePositions) {
      const slot = byPositionInning.get(`${pos}:${inning}`) ?? [];
      if (slot.length === 0) {
        errors.push({
          rule: "position-filled",
          message: `${pos} is empty in inning ${inning}`,
          inning,
          position: pos,
        });
      } else if (slot.length > 1) {
        const names = slot.map((s) => playerById.get(s.playerId)?.name ?? s.playerId).join(", ");
        errors.push({
          rule: "no-duplicate-fielders",
          message: `${pos} has multiple players in inning ${inning}: ${names}`,
          inning,
          position: pos,
        });
      }
    }
    // Any inactive field position with an assignment is also an error
    // (a disabled position should have no one in it).
    for (const [key, slot] of byPositionInning) {
      const [pos, inStr] = key.split(":");
      if (parseInt(inStr, 10) !== inning) continue;
      if (pos === "BENCH") continue;
      if (!activeSet.has(pos)) {
        for (const s of slot) {
          errors.push({
            rule: "no-disabled-position",
            message: `${playerById.get(s.playerId)?.name ?? s.playerId} is assigned to disabled position ${pos} in inning ${inning}`,
            playerId: s.playerId,
            inning,
            position: pos,
          });
        }
      }
    }
  }

  // Rule 2: every player has an assignment in every inning (BENCH counts).
  for (const player of players) {
    for (const inning of innings) {
      if (!byPlayerInning.has(`${player.id}:${inning}`)) {
        errors.push({
          rule: "player-assigned-every-inning",
          message: `${player.name} has no assignment in inning ${inning}`,
          playerId: player.id,
          inning,
        });
      }
    }
  }

  // Guard: anyone in assignments not on the roster.
  for (const a of assignments) {
    if (!playerIds.has(a.playerId)) {
      errors.push({
        rule: "player-on-roster",
        message: `Assignment references unknown player id ${a.playerId}`,
        playerId: a.playerId,
        inning: a.inning,
        position: a.position,
      });
    }
  }

  // Rule 3: nobody sits more than 2 innings. Rule 4: nobody sits 2 in a row.
  for (const player of players) {
    const benchInnings: number[] = [];
    for (const inning of innings) {
      const slot = byPlayerInning.get(`${player.id}:${inning}`);
      if (slot?.position === "BENCH") benchInnings.push(inning);
    }
    if (benchInnings.length > 2) {
      errors.push({
        rule: "max-bench-innings",
        message: `${player.name} sits ${benchInnings.length} innings (innings ${benchInnings.join(", ")}); max is 2`,
        playerId: player.id,
      });
    }
    for (let i = 1; i < benchInnings.length; i++) {
      if (benchInnings[i] === benchInnings[i - 1] + 1) {
        errors.push({
          rule: "no-consecutive-bench",
          message: `${player.name} sits innings ${benchInnings[i - 1]} and ${benchInnings[i]} back-to-back`,
          playerId: player.id,
          inning: benchInnings[i],
        });
      }
    }
  }

  // Rule 5: nobody plays a 0-rated position. LCF/RCF fall back to the CF rating.
  const ratingOf = (p: PlayerWithRatings, pos: string): number | undefined => {
    const r = p.ratings.find((rr) => rr.position === pos);
    if (r) return r.rating;
    if (pos === "LCF" || pos === "RCF") {
      return p.ratings.find((rr) => rr.position === "CF")?.rating;
    }
    return undefined;
  };
  for (const a of assignments) {
    if (a.position === "BENCH") continue;
    const player = playerById.get(a.playerId);
    if (!player) continue;
    const rating = ratingOf(player, a.position);
    if (rating === 0) {
      errors.push({
        rule: "no-zero-rated-position",
        message: `${player.name} is rated 0 at ${a.position} and can't play it (inning ${a.inning})`,
        playerId: a.playerId,
        inning: a.inning,
        position: a.position,
      });
    }
  }

  // Rule 6: every player gets at least one infield inning, unless no infield
  // position is possible for them (all infield ratings are 0 or missing).
  const INFIELD_POSITIONS = ["1B", "2B", "3B", "SS"].filter((p) => activeSet.has(p));
  for (const player of players) {
    const playedInfield = assignments.some(
      (a) => a.playerId === player.id && INFIELD_POSITIONS.includes(a.position),
    );
    if (playedInfield) continue;
    const canPlayInfield = INFIELD_POSITIONS.some((pos) => {
      const r = ratingOf(player, pos);
      return r !== undefined && r > 0;
    });
    if (!canPlayInfield) continue;
    errors.push({
      rule: "at-least-one-infield",
      message: `${player.name} never plays an infield position`,
      playerId: player.id,
    });
  }

  // Rule 7: held positions are honored.
  for (const hold of heldPositions) {
    const slot = byPlayerInning.get(`${hold.playerId}:${hold.inning}`);
    const player = playerById.get(hold.playerId);
    const who = player?.name ?? hold.playerId;
    if (!slot) {
      errors.push({
        rule: "held-position-honored",
        message: `${who} should be at ${hold.position} in inning ${hold.inning} (held) but has no assignment`,
        playerId: hold.playerId,
        inning: hold.inning,
        position: hold.position,
      });
    } else if (slot.position !== hold.position) {
      errors.push({
        rule: "held-position-honored",
        message: `${who} should be at ${hold.position} in inning ${hold.inning} (held) but is at ${slot.position}`,
        playerId: hold.playerId,
        inning: hold.inning,
        position: hold.position,
      });
    }
  }

  return errors;
}
