import { describe, expect, it } from "vitest";
import {
  CUSTOM_PIECES,
  SOMETHING_ELSE_SLUG,
  WHEN_OPTIONS,
  lowestPriceEUR,
  sizePriceEUR,
} from "@/config/custom-pieces";
import {
  isAllowedPieceImage,
  isReservedPieceSlug,
  rowToCustomPiece,
  slugifyPieceName,
  validateCustomPieceInput,
} from "@/lib/custom-pieces";

describe("custom pieces fallback list", () => {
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

  it("gives every starting piece a photo, so no desktop tile is a blank block", () => {
    for (const p of CUSTOM_PIECES.slice(0, 4)) expect(p.image, p.slug).toBeTruthy();
  });
});

describe("custom pieces from the admin", () => {
  const ok = { name: "Chunky throw", tab: "Throws", image: "", image_alt: "", display_order: 3 };

  it("accepts a valid piece and drops the description when there's no photo", () => {
    expect(validateCustomPieceInput({ ...ok, image_alt: "left over" })).toEqual({
      value: { name: "Chunky throw", tab: "Throws", image: null, image_alt: "", display_order: 3 },
    });
  });

  it("needs a name and a known tab", () => {
    expect(validateCustomPieceInput({ ...ok, name: "  " })).toHaveProperty("error");
    expect(validateCustomPieceInput({ ...ok, tab: "Hats" })).toHaveProperty("error");
    expect(validateCustomPieceInput(null)).toHaveProperty("error");
  });

  it("needs a photo description whenever there is a photo", () => {
    const photo = "https://res.cloudinary.com/demo/image/upload/v1/custom-pieces/a.jpg";
    expect(validateCustomPieceInput({ ...ok, image: photo })).toHaveProperty("error");
    expect(validateCustomPieceInput({ ...ok, image: photo, image_alt: "A red throw" })).toHaveProperty("value");
  });

  it("only allows site photos and Cloudinary uploads", () => {
    expect(isAllowedPieceImage("/images/tbk1.JPG")).toBe(true);
    expect(isAllowedPieceImage("https://res.cloudinary.com/x/image/upload/a.jpg")).toBe(true);
    expect(isAllowedPieceImage("http://res.cloudinary.com/x/a.jpg")).toBe(false);
    expect(isAllowedPieceImage("https://example.com/a.jpg")).toBe(false);
    expect(isAllowedPieceImage("/images/../secret")).toBe(false);
    expect(isAllowedPieceImage("javascript:alert(1)")).toBe(false);
  });

  it("rejects an order that isn't a whole number from 0 to 9999", () => {
    expect(validateCustomPieceInput({ ...ok, display_order: -1 })).toHaveProperty("error");
    expect(validateCustomPieceInput({ ...ok, display_order: 1.5 })).toHaveProperty("error");
    expect(validateCustomPieceInput({ ...ok, display_order: 10000 })).toHaveProperty("error");
  });

  it("makes URL-safe links from names", () => {
    expect(slugifyPieceName("Top-handle bag")).toBe("top-handle-bag");
    expect(slugifyPieceName("  Café   Throw!! ")).toBe("cafe-throw");
    expect(slugifyPieceName("***")).toBe("");
    expect(isReservedPieceSlug(SOMETHING_ELSE_SLUG)).toBe(true);
  });

  it("turns a table row into a piece with the shared sizes and no price", () => {
    const piece = rowToCustomPiece({ slug: "x", name: "X", tab: "Bags", image: null, image_alt: "", display_order: 0 });
    expect(piece).toMatchObject({ slug: "x", tab: "Bags", image: null, shippingWeightGrams: null });
    expect(piece.sizes.length).toBeGreaterThan(0);
    expect(lowestPriceEUR(piece)).toBeNull();
  });
});
