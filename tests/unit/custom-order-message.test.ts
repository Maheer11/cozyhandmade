// The homepage custom order tag's message builder (lib/custom-order/message).
// Pure functions: nothing is sent.
import { describe, it, expect } from "vitest";
import {
  CUSTOM_ORDER_LIMITS,
  SOMETHING_ELSE,
  customOrderRows,
  defaultChoices,
  type CustomOrderChoices,
} from "@/config/custom-order";
import {
  buildDescription,
  buildPayload,
  buildRequestSentence,
  buildWhatsAppMessage,
  missingFields,
  type CustomOrderDetails,
} from "@/lib/custom-order/message";

const base: CustomOrderDetails = { choices: defaultChoices, name: "Sarah", contact: "sarah@example.com", note: "" };
const withChoice = (key: keyof CustomOrderChoices, value: string): CustomOrderChoices => ({ ...defaultChoices, [key]: value });

describe("config", () => {
  it("every row's default is one of its options", () => {
    for (const row of customOrderRows) {
      expect(row.options.map((o) => o.value)).toContain(row.default);
    }
  });

  it("defaults read as the prototype's sentence", () => {
    expect(buildRequestSentence(defaultChoices)).toBe("I'd like a throw in wine red for myself, and I need it any time.");
  });
});

describe("buildRequestSentence: every option", () => {
  const pieces: Record<string, string> = {
    throw: "I'd like a throw in",
    "baby blanket": "I'd like a baby blanket in",
    bag: "I'd like a bag in",
    "Moses basket": "I'd like a Moses basket in",
    [SOMETHING_ELSE]: "I'd like something else in",
  };
  for (const [piece, start] of Object.entries(pieces)) {
    it(`piece: ${piece}`, () => {
      expect(buildRequestSentence(withChoice("piece", piece))).toMatch(new RegExp(`^${start} `));
    });
  }

  it("never says 'a something else'", () => {
    expect(buildRequestSentence(withChoice("piece", SOMETHING_ELSE))).not.toContain("a something else");
  });

  const rest = customOrderRows.filter((r) => r.key !== "piece");
  for (const row of rest) {
    for (const { value } of row.options) {
      it(`${row.key}: ${value}`, () => {
        const sentence = buildRequestSentence(withChoice(row.key, value));
        const expected = { colour: ` in ${value} for`, who: ` for ${value},`, time: `I need it ${value}.` }[
          row.key as "colour" | "who" | "time"
        ];
        expect(sentence).toContain(expected);
      });
    }
  }
});

describe("description and WhatsApp message", () => {
  it("without a note: just the sentence", () => {
    expect(buildDescription(defaultChoices, "   ")).toBe(buildRequestSentence(defaultChoices));
  });

  it("with a note: the sentence, then 'Anything else:' and the trimmed note", () => {
    expect(buildDescription(defaultChoices, "  Size: single bed  ")).toBe(
      "I'd like a throw in wine red for myself, and I need it any time.\nAnything else:\nSize: single bed",
    );
  });

  it("something else: the note is what they'd like made", () => {
    const choices = withChoice("piece", SOMETHING_ELSE);
    expect(buildDescription(choices, "A tea cosy")).toBe(
      "I'd like something else in wine red for myself, and I need it any time.\nWhat I'd like made:\nA tea cosy",
    );
  });

  it("the WhatsApp message carries the request, name and contact", () => {
    expect(buildWhatsAppMessage({ ...base, note: "Fringed edges" })).toBe(
      [
        "Hi! I'd like to place a custom order ✦",
        "",
        "I'd like a throw in wine red for myself, and I need it any time.",
        "Anything else:",
        "Fringed edges",
        "",
        "Name: Sarah",
        "Contact: sarah@example.com",
      ].join("\n"),
    );
  });
});

describe("buildPayload", () => {
  it("sends the piece as the category and the sentence plus note as the description", () => {
    expect(buildPayload({ ...base, name: " Sarah ", note: "Fringed edges" })).toEqual({
      name: "Sarah",
      contact: "sarah@example.com",
      category: "throw",
      description: "I'd like a throw in wine red for myself, and I need it any time.\nAnything else:\nFringed edges",
    });
  });

  it("keeps every field within the API's limits", () => {
    const payload = buildPayload({
      choices: withChoice("piece", SOMETHING_ELSE),
      name: "n".repeat(500),
      contact: "c".repeat(500),
      note: "x".repeat(10_000),
    });
    expect(payload.name).toHaveLength(100);
    expect(payload.contact).toHaveLength(200);
    expect(payload.category.length).toBeLessThanOrEqual(100);
    expect(payload.description.length).toBeLessThanOrEqual(3000);
    expect(payload.description).toContain("x".repeat(CUSTOM_ORDER_LIMITS.note));
    expect(payload.description).not.toContain("x".repeat(CUSTOM_ORDER_LIMITS.note + 1));
  });
});

describe("missingFields", () => {
  it("name and contact are required", () => {
    expect(missingFields({ ...base, name: " ", contact: "" })).toEqual(["name", "contact"]);
    expect(missingFields(base)).toEqual([]);
  });

  it("the note is optional, unless the piece is something else (then it comes first)", () => {
    expect(missingFields({ ...base, note: "" })).toEqual([]);
    expect(missingFields({ ...base, name: "", choices: withChoice("piece", SOMETHING_ELSE) })).toEqual(["note", "name"]);
  });
});
