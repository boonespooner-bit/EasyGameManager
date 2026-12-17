import type { PlayerWithRatings, GameAssignment } from "@/types";
import { activePositionsFor } from "@/types";
import { validateLineup, type ValidationError } from "@/lib/validate-lineup";

// Everything the AI needs to reason about one game, with last names stripped.
export type AiGameContext = {
  inningsCount: number;
  extraOutfielder: boolean;
  disabledPositions: string[];
  heldPositions: { playerId: string; inning: number; position: string }[];
  // Public (id, firstName only) view of the roster + ratings.
  players: {
    id: string;
    firstName: string;
    battingOrder: number;
    ratings: { position: string; rating: number }[];
  }[];
  currentGrid: {
    playerId: string;
    firstName: string;
    inning: number;
    position: string;
  }[];
};

export type AiLineupResult = {
  proposedGrid: GameAssignment[];
  explanation: string;
  warnings: string[];
  attempts: number;
};

const DEFAULT_MODEL = "claude-sonnet-5-5";
const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
const MAX_ATTEMPTS = 3;

function systemPrompt(context: AiGameContext): string {
  const activePositions = activePositionsFor(
    context.extraOutfielder,
    context.disabledPositions,
  );
  return `You are helping a youth baseball coach plan their lineup. You will be given:
- The roster with each player's first name and a rating from 0-10 at every position (0 means they can't play there).
- The current ${context.inningsCount}-inning grid: who's at what position each inning.
- Any held positions the coach has locked in.
- The coach's request in plain English.

Return a single JSON object with this exact shape and NOTHING else:

{
  "assignments": [
    { "playerId": "<id>", "inning": <1-${context.inningsCount}>, "position": "<POS or BENCH>" },
    ...
  ],
  "explanation": "<one short paragraph on what you changed and why>",
  "warnings": ["<any notes the coach should know>", ...]
}

Rules you must obey:
1. Every active position is filled every inning exactly once: ${activePositions.join(", ")}.
2. Every player has exactly one slot (position or BENCH) every inning. No duplicates.
3. Nobody sits more than 2 innings total.
4. Nobody sits 2 innings in a row.
5. Nobody plays a position they're rated 0 at. LCF/RCF fall back to the CF rating.
6. Every player gets at least one infield inning (1B/2B/3B/SS), unless their infield ratings are all 0.
7. Honor every held position from the coach. These are non-negotiable.
${context.disabledPositions.length > 0 ? `8. The following positions are DISABLED and must have nobody in them: ${context.disabledPositions.join(", ")}.` : ""}

Use the current grid as your starting point. Make the minimum changes needed to satisfy the coach's request. Reply with JSON only — no markdown, no prose outside the JSON.`;
}

function userPrompt(context: AiGameContext, message: string, prevErrors?: ValidationError[]): string {
  const rosterLines = context.players
    .map((p) => {
      const ratings = p.ratings
        .map((r) => `${r.position}:${r.rating}`)
        .join(" ");
      return `  - ${p.firstName} (id=${p.id}, batting #${p.battingOrder}): ${ratings}`;
    })
    .join("\n");

  const gridLines: string[] = [];
  for (let i = 1; i <= context.inningsCount; i++) {
    const inningAssigns = context.currentGrid
      .filter((g) => g.inning === i)
      .map((g) => `${g.firstName}@${g.position}`)
      .join(", ");
    gridLines.push(`  Inning ${i}: ${inningAssigns}`);
  }

  const heldLines = context.heldPositions.length
    ? context.heldPositions
        .map((h) => {
          const name = context.players.find((p) => p.id === h.playerId)?.firstName ?? h.playerId;
          return `  - ${name} must be at ${h.position} in inning ${h.inning}`;
        })
        .join("\n")
    : "  (none)";

  const retry = prevErrors && prevErrors.length
    ? `\n\nYour previous proposal broke these rules. Fix them and try again:\n${prevErrors.map((e) => `  - ${e.message}`).join("\n")}`
    : "";

  return `Roster:
${rosterLines}

Held positions:
${heldLines}

Current grid:
${gridLines.join("\n")}

Coach's request: ${message}${retry}`;
}

async function callAnthropic(
  system: string,
  user: string,
  apiKey: string,
  model: string,
): Promise<string> {
  const res = await fetch(ANTHROPIC_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      // A full 6-inning grid for 13 players is ~80 lines of JSON plus
      // the explanation — 4k tokens was cutting off mid-string. 16k
      // leaves comfortable headroom for longer rosters and explanations.
      max_tokens: 16000,
      system,
      messages: [{ role: "user", content: user }],
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Anthropic API ${res.status}: ${body.slice(0, 500)}`);
  }
  const data = await res.json();
  // Find the first text block anywhere in content — the response may start
  // with a thinking block or other non-text block depending on the model.
  const blocks = Array.isArray(data?.content) ? data.content : [];
  const textBlock = blocks.find(
    (b: unknown): b is { type: string; text: string } =>
      typeof b === "object" &&
      b !== null &&
      (b as { type?: unknown }).type === "text" &&
      typeof (b as { text?: unknown }).text === "string",
  );
  if (!textBlock) {
    const stop = data?.stop_reason ?? "unknown";
    const types = blocks.map((b: { type?: string }) => b?.type ?? "?").join(",");
    throw new Error(
      `Anthropic returned no text content (stop_reason=${stop}, blocks=[${types}])`,
    );
  }
  if (data?.stop_reason === "max_tokens") {
    throw new Error(
      "The AI's response was cut off because it hit the output-token limit. Try a shorter request, or ask your admin to raise max_tokens.",
    );
  }
  return textBlock.text;
}

function parseResponse(text: string): {
  assignments: { playerId: string; inning: number; position: string }[];
  explanation: string;
  warnings: string[];
} {
  // Strip common fencing just in case.
  let body = text.trim();
  if (body.startsWith("```")) {
    body = body.replace(/^```(?:json)?\s*/, "").replace(/\s*```\s*$/, "");
  }
  const parsed = JSON.parse(body);
  if (!Array.isArray(parsed?.assignments)) {
    throw new Error("Response missing assignments array");
  }
  return {
    assignments: parsed.assignments,
    explanation: typeof parsed.explanation === "string" ? parsed.explanation : "",
    warnings: Array.isArray(parsed.warnings) ? parsed.warnings.filter((w: unknown) => typeof w === "string") : [],
  };
}

// Run the AI conversation. Validates each proposal and feeds errors back
// up to MAX_ATTEMPTS. Throws on API/parse failure or if we can't get a
// valid grid in the allowed attempts.
export async function askAiForLineup(
  context: AiGameContext,
  players: PlayerWithRatings[],
  coachMessage: string,
  apiKey: string,
  model: string = DEFAULT_MODEL,
): Promise<AiLineupResult> {
  const system = systemPrompt(context);
  let prevErrors: ValidationError[] | undefined;
  let lastErrors: ValidationError[] = [];

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const text = await callAnthropic(
      system,
      userPrompt(context, coachMessage, prevErrors),
      apiKey,
      model,
    );
    const parsed = parseResponse(text);

    // Attach playerName for the GameAssignment shape the UI expects.
    const proposedGrid: GameAssignment[] = parsed.assignments.map((a) => ({
      playerId: a.playerId,
      playerName:
        players.find((p) => p.id === a.playerId)?.name ??
        context.players.find((p) => p.id === a.playerId)?.firstName ??
        a.playerId,
      inning: a.inning,
      position: a.position as GameAssignment["position"],
    }));

    const errors = validateLineup(proposedGrid, players, {
      inningsCount: context.inningsCount,
      extraOutfielder: context.extraOutfielder,
      disabledPositions: context.disabledPositions,
      heldPositions: context.heldPositions,
    });

    if (errors.length === 0) {
      return {
        proposedGrid,
        explanation: parsed.explanation,
        warnings: parsed.warnings,
        attempts: attempt,
      };
    }

    lastErrors = errors;
    prevErrors = errors;
  }

  const summary = lastErrors
    .slice(0, 5)
    .map((e) => `• ${e.message}`)
    .join("\n");
  throw new Error(
    `The AI couldn't produce a valid lineup after ${MAX_ATTEMPTS} tries. Last errors:\n${summary}`,
  );
}
