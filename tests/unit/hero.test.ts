import { describe, expect, it } from "vitest";
import { HERO_MAX, parseHeroIds, pickHeroRows } from "@/lib/hero";

const row = (id: string, hero_position: number | null = null) => ({ id, hero_position });

describe("pickHeroRows", () => {
  it("shows the picks only, in their order", () => {
    const rows = [row("newest"), row("b", 2), row("c"), row("a", 1)];
    expect(pickHeroRows(rows).map((r) => r.id)).toEqual(["a", "b"]);
  });

  it("falls back to every in-stock row (newest first) when nothing is picked", () => {
    const rows = [row("newest"), row("older"), row("oldest")];
    expect(pickHeroRows(rows).map((r) => r.id)).toEqual(["newest", "older", "oldest"]);
  });

  it("falls back when none of the picks is in the list (e.g. all sold out)", () => {
    // Sold-out picks are filtered out before pickHeroRows, so the list has none.
    expect(pickHeroRows([row("x"), row("y")]).map((r) => r.id)).toEqual(["x", "y"]);
  });

  it("works when the column is missing (migration 020 not applied)", () => {
    const rows: { id: string; hero_position?: number | null }[] = [{ id: "a" }, { id: "b" }];
    expect(pickHeroRows(rows)).toEqual(rows);
  });

  it("returns an empty hero for an empty list", () => {
    expect(pickHeroRows([])).toEqual([]);
  });
});

describe("parseHeroIds", () => {
  it("keeps order and drops duplicates", () => {
    expect(parseHeroIds(["b", "a", "b"])).toEqual({ ids: ["b", "a"] });
  });

  it("accepts an empty list (clears the hero)", () => {
    expect(parseHeroIds([])).toEqual({ ids: [] });
  });

  it("rejects anything that isn't a list of non-empty strings", () => {
    for (const bad of [undefined, null, "a", 3, {}, [1], [""], ["  "], ["x".repeat(101)]]) {
      expect(parseHeroIds(bad)).toHaveProperty("error");
    }
  });

  it(`rejects more than ${HERO_MAX} products`, () => {
    const ids = Array.from({ length: HERO_MAX + 1 }, (_, i) => `p${i}`);
    expect(parseHeroIds(ids)).toHaveProperty("error");
    expect(parseHeroIds(ids.slice(0, HERO_MAX))).toEqual({ ids: ids.slice(0, HERO_MAX) });
  });
});
