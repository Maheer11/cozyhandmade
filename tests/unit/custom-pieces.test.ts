import { describe, expect, it } from "vitest";
import {
  CUSTOM_PIECES,
  DESKTOP_HERO_TILES,
  SOMETHING_ELSE_SLUG,
  WHEN_OPTIONS,
  findCustomPiece,
  lowestPriceEUR,
  sizePriceEUR,
} from "@/config/custom-pieces";

describe("custom pieces config", () => {
  it("has unique, URL-safe slugs that don't clash with Something else", () => {
    const slugs = CUSTOM_PIECES.map((p) => p.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const s of slugs) expect(s).toMatch(/^[a-z0-9-]+$/);
    expect(slugs).not.toContain(SOMETHING_ELSE_SLUG);
  });

  it("gives every photo alt text", () => {
    for (const p of CUSTOM_PIECES) if (p.image) expect(p.imageAlt.trim(), p.slug).not.toBe("");
  });

  it("never sets a price of 0 (a missing price is null)", () => {
    for (const p of CUSTOM_PIECES) for (const s of p.sizes) expect(s.priceEUR, `${p.slug} ${s.name}`).not.toBe(0);
  });

  it("treats missing prices as null, never 0", () => {
    const piece = { ...CUSTOM_PIECES[0], sizes: [{ name: "Small", priceEUR: null }, { name: "Large", priceEUR: 0 }] };
    expect(lowestPriceEUR(piece)).toBeNull();
    expect(sizePriceEUR(piece, "Large")).toBeNull();
    const priced = { ...piece, sizes: [{ name: "Small", priceEUR: 40 }, { name: "Large", priceEUR: 90 }] };
    expect(lowestPriceEUR(priced)).toBe(40);
    expect(sizePriceEUR(priced, "Large")).toBe(90);
  });

  it("offers exactly the three 'When?' choices", () => {
    expect(WHEN_OPTIONS).toEqual(["No rush", "In a month", "Sooner"]);
  });

  it("points every desktop tile at a real piece", () => {
    for (const t of Object.values(DESKTOP_HERO_TILES)) expect(findCustomPiece(t.slug), t.slug).toBeDefined();
  });
});
