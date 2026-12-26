// WhatsApp numbers are stored in international format ("+353871234567"), which
// is what a wa.me link needs. Customers type them the way they say them, so the
// delivery country fills in the code when it's missing.

const DIAL_CODES: Record<string, string> = {
  IE: "353", GB: "44", DE: "49", FR: "33", AU: "61", US: "1", CA: "1", NG: "234",
};
/** Codes where a leading 0 is dropped after the country code. */
const DROPS_ZERO = ["353", "44", "49", "33", "61", "234"];

/** The number as "+<digits>", or null if it can't be a full phone number. */
export function normalisePhone(raw: string, country: string): string | null {
  const cleaned = raw.replace(/\(0\)/g, "").replace(/[\s().\-–/]/g, "");
  if (!/^\+?\d+$/.test(cleaned)) return null;

  const dial = DIAL_CODES[country];
  let digits: string;
  if (cleaned.startsWith("+")) digits = cleaned.slice(1);
  else if (cleaned.startsWith("00")) digits = cleaned.slice(2);
  else if (!dial) return null;
  else if (dial === "1") digits = cleaned.length === 11 && cleaned.startsWith("1") ? cleaned : `1${cleaned}`;
  else if (cleaned.startsWith("0")) digits = dial + cleaned.slice(1);
  else if (cleaned.startsWith(dial) && cleaned.length >= dial.length + 8) digits = cleaned;
  else digits = dial + cleaned;

  const code = DROPS_ZERO.find((c) => digits.startsWith(`${c}0`));
  if (code) digits = code + digits.slice(code.length + 1);
  if (digits.startsWith("1") && digits.length !== 11) return null;
  return /^[1-9]\d{8,14}$/.test(digits) ? `+${digits}` : null;
}
