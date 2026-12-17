import { describe, it, expect } from "vitest";
import { survivingHeldPositions } from "@/lib/regenerate";

describe("survivingHeldPositions", () => {
  it("returns [] for null/undefined/empty input", () => {
    expect(survivingHeldPositions(null, ["p1"])).toEqual([]);
    expect(survivingHeldPositions(undefined, ["p1"])).toEqual([]);
    expect(survivingHeldPositions([], ["p1"])).toEqual([]);
  });

  it("keeps holds for players still on the roster", () => {
    const held = [
      { playerId: "p1", inning: 1, position: "P" },
      { playerId: "p2", inning: 2, position: "SS" },
    ];
    expect(survivingHeldPositions(held, ["p1", "p2", "p3"])).toEqual(held);
  });

  it("drops holds for players removed from the roster", () => {
    const held = [
      { playerId: "p1", inning: 1, position: "P" },
      { playerId: "p2", inning: 2, position: "SS" },
      { playerId: "p3", inning: 3, position: "1B" },
    ];
    expect(survivingHeldPositions(held, ["p1", "p3"])).toEqual([
      { playerId: "p1", inning: 1, position: "P" },
      { playerId: "p3", inning: 3, position: "1B" },
    ]);
  });

  it("drops all holds when none of their players are on the roster", () => {
    const held = [
      { playerId: "p1", inning: 1, position: "P" },
      { playerId: "p2", inning: 2, position: "SS" },
    ];
    expect(survivingHeldPositions(held, ["p3", "p4"])).toEqual([]);
  });

  it("accepts a Set for rosterPlayerIds", () => {
    const held = [{ playerId: "p1", inning: 1, position: "P" }];
    expect(survivingHeldPositions(held, new Set(["p1"]))).toEqual(held);
  });
});
