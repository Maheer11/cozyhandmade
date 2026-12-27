// "Updates" (admin product-update emails): the block model.
//
// Shared by the browser editor and the server. The server never trusts what
// the browser sends: every save, preview and send runs the blocks through
// normalizeBlocks() first, and sends are refused while validateUpdate()
// reports errors.
//
// Text blocks support two inline styles, typed by the editor's toolbar:
//   **bold**            → <strong>
//   [label](https://…)  → a link (https: or mailto: only)

export interface UpdateImage {
  /** Absolute https URL (Cloudinary upload). */
  url: string;
  alt: string;
  /** Optional https link the image points to. */
  link: string;
}

export interface GalleryImage extends UpdateImage {
  caption: string;
}

export type Block =
  | { id: string; type: "heading"; text: string }
  | { id: string; type: "text"; text: string }
  | ({ id: string; type: "image" } & UpdateImage)
  | { id: string; type: "gallery"; layout: "grid" | "stack"; images: GalleryImage[] }
  | { id: string; type: "button"; label: string; url: string };

export type BlockType = Block["type"];

export interface UpdateContent {
  subject: string;
  previewText: string;
  blocks: Block[];
}

/** An update as the admin pages see it (camelCase, blocks normalised). */
export interface UpdateDto extends UpdateContent {
  id: string;
  status: "draft" | "sending" | "sent" | "failed";
  /** False once sent, sending, or a failed send that already reached Resend. */
  editable: boolean;
  recipientCount: number | null;
  sentAt: string | null;
  sentBy: string | null;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
}

export const LIMITS = {
  blocks: 50,
  galleryImages: 12,
  subject: 200,
  previewText: 300,
  text: 5000,
  short: 300,
  url: 2048,
} as const;

/* ── Construction ─────────────────────────────────────────────────────────── */

export function newBlockId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

export function emptyBlock(type: BlockType): Block {
  const id = newBlockId();
  switch (type) {
    case "heading": return { id, type, text: "" };
    case "text": return { id, type, text: "" };
    case "image": return { id, type, url: "", alt: "", link: "" };
    case "gallery": return { id, type, layout: "grid", images: [] };
    case "button": return { id, type, label: "", url: "" };
  }
}

export function emptyGalleryImage(): GalleryImage {
  return { url: "", alt: "", link: "", caption: "" };
}

/* ── Normalising untrusted input ──────────────────────────────────────────── */

function str(v: unknown, max: number): string {
  return typeof v === "string" ? v.slice(0, max) : "";
}

function line(v: unknown, max: number = LIMITS.short): string {
  return str(v, max).replace(/\s+/g, " ").trim();
}

function idOf(v: unknown): string {
  return typeof v === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(v) ? v : newBlockId();
}

function image(v: Record<string, unknown>): UpdateImage {
  return { url: line(v.url, LIMITS.url), alt: line(v.alt), link: line(v.link, LIMITS.url) };
}

/** Turns whatever arrived (JSON from the browser or the DB) into valid blocks. Unknown types are dropped. */
export function normalizeBlocks(input: unknown): Block[] {
  if (!Array.isArray(input)) return [];
  const out: Block[] = [];
  for (const raw of input.slice(0, LIMITS.blocks)) {
    if (!raw || typeof raw !== "object") continue;
    const b = raw as Record<string, unknown>;
    const id = idOf(b.id);
    switch (b.type) {
      case "heading":
        out.push({ id, type: "heading", text: line(b.text) });
        break;
      case "text":
        out.push({ id, type: "text", text: str(b.text, LIMITS.text).replace(/\r\n?/g, "\n") });
        break;
      case "image":
        out.push({ id, type: "image", ...image(b) });
        break;
      case "gallery": {
        const images = Array.isArray(b.images) ? b.images : [];
        out.push({
          id,
          type: "gallery",
          layout: b.layout === "stack" ? "stack" : "grid",
          images: images
            .slice(0, LIMITS.galleryImages)
            .filter((i): i is Record<string, unknown> => !!i && typeof i === "object")
            .map((i) => ({ ...image(i), caption: line(i.caption) })),
        });
        break;
      }
      case "button":
        out.push({ id, type: "button", label: line(b.label, 80), url: line(b.url, LIMITS.url) });
        break;
    }
  }
  return out;
}

export function normalizeContent(input: unknown): UpdateContent {
  const c = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  return {
    subject: line(c.subject, LIMITS.subject),
    previewText: line(c.previewText, LIMITS.previewText),
    blocks: normalizeBlocks(c.blocks),
  };
}

/* ── URLs ─────────────────────────────────────────────────────────────────── */

/** An absolute https URL (images, buttons). */
export function isHttpsUrl(v: string): boolean {
  try {
    const u = new URL(v);
    return u.protocol === "https:" && !!u.hostname;
  } catch {
    return false;
  }
}

/** A link a reader may click: https or mailto. */
export function isSafeLink(v: string): boolean {
  if (isHttpsUrl(v)) return true;
  try {
    const u = new URL(v);
    return u.protocol === "mailto:" && u.pathname.includes("@");
  } catch {
    return false;
  }
}

/* ── Inline formatting (**bold**, [label](url)) ───────────────────────────── */

export interface InlineRun {
  text: string;
  bold: boolean;
  /** Set for links with a safe URL. */
  href?: string;
}

const LINK = /\[([^\]\n]+)\]\(([^)\s]+)\)/g;
const BOLD = /\*\*([^*\n](?:[^\n]*?[^*\n])?)\*\*/g;

function splitBold(text: string, href?: string): InlineRun[] {
  const runs: InlineRun[] = [];
  let last = 0;
  for (const m of text.matchAll(BOLD)) {
    if (m.index > last) runs.push({ text: text.slice(last, m.index), bold: false, href });
    runs.push({ text: m[1], bold: true, href });
    last = m.index + m[0].length;
  }
  if (last < text.length) runs.push({ text: text.slice(last), bold: false, href });
  return runs;
}

/**
 * Splits one line of text into runs. A link with an unsafe URL stays as its
 * literal text (validateUpdate reports it), so nothing unsafe is ever linked.
 */
export function parseInline(text: string): InlineRun[] {
  const runs: InlineRun[] = [];
  let last = 0;
  for (const m of text.matchAll(LINK)) {
    if (!isSafeLink(m[2])) continue;
    if (m.index > last) runs.push(...splitBold(text.slice(last, m.index)));
    runs.push(...splitBold(m[1], m[2]));
    last = m.index + m[0].length;
  }
  if (last < text.length) runs.push(...splitBold(text.slice(last)));
  return runs;
}

/** Links typed in a text block whose URL is not https/mailto. */
export function unsafeLinks(text: string): string[] {
  return [...text.matchAll(LINK)].filter((m) => !isSafeLink(m[2])).map((m) => m[2]);
}

/** Paragraphs (split on blank lines), each a list of lines. Empty input → []. */
export function paragraphs(text: string): string[][] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.split("\n").map((l) => l.trim()).filter(Boolean))
    .filter((lines) => lines.length > 0);
}

/* ── Emptiness & validation ───────────────────────────────────────────────── */

/** True when a block has nothing to render (the renderer skips it). */
export function isEmptyBlock(b: Block): boolean {
  switch (b.type) {
    case "heading": return !b.text.trim();
    case "text": return paragraphs(b.text).length === 0;
    case "image": return !b.url;
    case "gallery": return !b.images.some((i) => i.url);
    case "button": return !b.label && !b.url;
  }
}

export interface Issue {
  blockId?: string;
  message: string;
}

export interface Validation {
  /** Block sending (test and broadcast) until fixed. */
  errors: Issue[];
  /** Shown to the owner; sending is still allowed. */
  warnings: Issue[];
}

const LABEL: Record<BlockType, string> = {
  heading: "Heading",
  text: "Text",
  image: "Image",
  gallery: "Gallery",
  button: "Button",
};

export function validateUpdate(c: UpdateContent): Validation {
  const errors: Issue[] = [];
  const warnings: Issue[] = [];

  if (!c.subject) errors.push({ message: "Add a subject line." });
  if (!c.previewText) warnings.push({ message: "No preview text: inboxes will show the start of the email instead." });
  if (!c.blocks.some((b) => !isEmptyBlock(b))) errors.push({ message: "Add some content: every block is empty." });

  c.blocks.forEach((b, i) => {
    const where = `${LABEL[b.type]} block ${i + 1}`;
    const err = (message: string) => errors.push({ blockId: b.id, message: `${where}: ${message}` });
    const warn = (message: string) => warnings.push({ blockId: b.id, message: `${where}: ${message}` });

    if (isEmptyBlock(b)) {
      warn("empty, it will be left out.");
      return;
    }
    switch (b.type) {
      case "text":
        for (const url of unsafeLinks(b.text)) err(`the link "${url}" must start with https:// (or mailto:).`);
        break;
      case "image":
        if (!isHttpsUrl(b.url)) err("the image URL must start with https://.");
        if (b.link && !isSafeLink(b.link)) err("the image link must start with https://.");
        if (!b.alt) warn("add alt text so the image makes sense when images are off.");
        break;
      case "gallery":
        b.images.forEach((img, n) => {
          if (!img.url) {
            if (img.caption || img.link || img.alt) err(`image ${n + 1} has no picture uploaded.`);
            return;
          }
          if (!isHttpsUrl(img.url)) err(`image ${n + 1}: the URL must start with https://.`);
          if (img.link && !isSafeLink(img.link)) err(`image ${n + 1}: the link must start with https://.`);
          if (!img.alt) warn(`image ${n + 1}: add alt text.`);
        });
        break;
      case "button":
        if (!b.label) err("add a label.");
        if (!isSafeLink(b.url)) err("the URL must start with https://.");
        break;
    }
  });

  return { errors, warnings };
}
