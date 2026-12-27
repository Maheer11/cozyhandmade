import { describe, expect, it } from "vitest";
import { CUSTOM_REQUEST_LINES } from "@/config/custom-order";
import { isReservedPieceSlug } from "@/lib/custom-pieces";
import { EMPTY_CONTACT, validateContact } from "@/lib/custom-order/contact";
import { requestWhatsAppMessage } from "@/lib/custom-order/messages";
import { parseRequestPayload } from "@/lib/custom-order/orders";
import { buildPayload, cleanRequest, emptyRequest, missingLines, receiptRows } from "@/lib/custom-order/request";

const request = { piece: "Chunky throw", colours: "wine red", size: "", when: "", gift: true };
const contact = { ...EMPTY_CONTACT, name: "Sarah", email: "sarah@example.com" };

describe("custom order request (homepage tag)", () => {
  it("needs only the piece and the colours; spaces don't count", () => {
    expect(missingLines(emptyRequest())).toEqual(["piece", "colours"]);
    expect(missingLines({ ...request, colours: "   " })).toEqual(["colours"]);
    expect(missingLines(request)).toEqual([]);
  });

  it("trims every line and cuts it to its limit", () => {
    const cleaned = cleanRequest({ ...request, piece: "  throw ", when: "x".repeat(500) });
    expect(cleaned.piece).toBe("throw");
    expect(cleaned.when).toHaveLength(CUSTOM_REQUEST_LINES.find((l) => l.key === "when")!.max);
  });

  it("fills empty optional lines on the receipt", () => {
    expect(receiptRows(request).map((r) => r.value)).toEqual(["Chunky throw", "wine red", "We'll suggest one", "Any time", "Yes"]);
  });

  it("sends what was typed, and the server accepts it even at the limits", () => {
    expect(buildPayload(request, contact, " Add her name ")).toMatchObject({
      pieceName: "Chunky throw", colours: "wine red", forWhom: "A gift", notes: "Add her name", country: "IE", email: "sarah@example.com",
    });
    const long = "x".repeat(5000);
    const p = buildPayload({ piece: long, colours: long, size: long, when: long, gift: false }, contact, "n".repeat(1000));
    expect(parseRequestPayload(p)).toHaveProperty("value");
  });

  it("the WhatsApp message carries the reference and the request, without empty lines for blanks", () => {
    const text = requestWhatsAppMessage(buildPayload(request, contact, ""), "AB12CD34");
    for (const part of ["AB12CD34", "Piece: Chunky throw", "Colours: wine red", "For: A gift", "Delivery to: Ireland", "Name: Sarah"]) expect(text).toContain(part);
    expect(text).not.toContain("Size:");
  });

  it("asks for a name and an email; WhatsApp is optional but must be a real number", () => {
    expect(Object.keys(validateContact(EMPTY_CONTACT))).toEqual(["name", "email"]);
    expect(validateContact(contact)).toEqual({});
    expect(validateContact({ ...contact, whatsapp: "12" }).whatsapp).toBeTruthy();
    expect(validateContact({ ...contact, country: "Other" }).otherCountry).toBeTruthy();
  });

  it("keeps the request page's address free of custom pieces", () => {
    expect(isReservedPieceSlug("request")).toBe(true);
  });
});
