// "Updates": blocks → email HTML + plain text. The ONE renderer used by the
// dashboard preview, "Send test" and the broadcast, so the preview is exactly
// what is sent.
//
// Email-client rules (same as lib/subscribe/emails.ts): table layout, 600px
// max, every style inline, no <style>, no flex/grid, no JavaScript, absolute
// image URLs, Arial/Helvetica fallback fonts. The gallery is a static image
// grid: two columns where there is room, one on phones (inline-block cells
// that wrap, with Outlook ghost tables). No carousel in the email.

import { C, HEAD, SANS, esc, footerTextLines, renderFrame } from "@/lib/subscribe/emails";
import {
  isEmptyBlock,
  isHttpsUrl,
  isSafeLink,
  paragraphs,
  parseInline,
  type Block,
  type GalleryImage,
  type UpdateContent,
} from "./blocks";

/** Resend swaps this for each contact's unsubscribe link in a Broadcast. */
export const RESEND_UNSUBSCRIBE_PLACEHOLDER = "{{{RESEND_UNSUBSCRIBE_URL}}}";

/** Inner width of the white card: 600 − 2 × 32px padding. */
const CONTENT = 536;
const GAP = 16;
const HALF = (CONTENT - GAP) / 2; // 260

export interface RenderOptions {
  siteUrl: string;
  /** Footer unsubscribe link. Defaults to Resend's broadcast placeholder. */
  unsubscribeUrl?: string;
}

/**
 * Cloudinary delivery URL sized for email: 2× the display width, quality
 * auto. Other hosts are left alone. The format is kept (no f_auto), because
 * some desktop clients can't show WebP/AVIF.
 */
export function emailImageUrl(url: string, displayWidth: number): string {
  try {
    const u = new URL(url);
    if (u.hostname !== "res.cloudinary.com" || !u.pathname.includes("/image/upload/")) return url;
    u.pathname = u.pathname.replace("/image/upload/", `/image/upload/c_limit,w_${displayWidth * 2},q_auto/`);
    return u.toString();
  } catch {
    return url;
  }
}

/* ── HTML pieces ──────────────────────────────────────────────────────────── */

/** One block's row, with the vertical gap below it. */
function row(inner: string, bottom = 20, align = "left"): string {
  return `<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0"><tr><td align="${align}" style="padding:0 0 ${bottom}px 0;">${inner}</td></tr></table>`;
}

function inlineHtml(text: string): string {
  return parseInline(text)
    .map((r) => {
      let s = esc(r.text);
      if (r.bold) s = `<strong style="font-weight:bold;">${s}</strong>`;
      if (r.href) s = `<a href="${esc(r.href)}" target="_blank" style="color:${C.burgundy};text-decoration:underline;">${s}</a>`;
      return s;
    })
    .join("");
}

function imgTag(src: string, alt: string, width: number, radius: number): string {
  return `<img src="${esc(src)}" width="${width}" alt="${esc(alt)}" style="display:block;width:100%;max-width:${width}px;height:auto;border:0;outline:none;text-decoration:none;border-radius:${radius}px;font-family:${SANS};font-size:14px;line-height:20px;color:${C.stone};">`;
}

function linked(inner: string, href: string): string {
  return href ? `<a href="${esc(href)}" target="_blank" style="display:block;text-decoration:none;">${inner}</a>` : inner;
}

function caption(text: string): string {
  return text
    ? `<p style="margin:8px 0 0 0;font-family:${SANS};font-size:14px;line-height:20px;color:${C.stone};text-align:left;">${esc(text)}</p>`
    : "";
}

/** Gallery images that can actually be shown. */
function shownImages(images: GalleryImage[]): GalleryImage[] {
  return images.filter((i) => i.url && isHttpsUrl(i.url));
}

/** Where a gallery image points: its own link, else the shop. */
function galleryHref(img: GalleryImage, siteUrl: string): string {
  return img.link && isSafeLink(img.link) ? img.link : siteUrl;
}

function galleryHtml(images: GalleryImage[], layout: "grid" | "stack", siteUrl: string): string {
  if (layout === "stack" || images.length === 1) {
    return images
      .map((img, i) =>
        row(
          linked(imgTag(emailImageUrl(img.url, CONTENT), img.alt, CONTENT, 16), galleryHref(img, siteUrl)) + caption(img.caption),
          i === images.length - 1 ? 20 : 16,
        ),
      )
      .join("\n");
  }

  // Two-column grid: each cell is an inline-block that wraps to one column
  // when the screen is narrower than two cells. Outlook (mso) ignores
  // inline-block, so it gets a ghost table with two cells per row.
  const cells = images.map((img, i) => {
    const cell = `<div style="display:inline-block;width:100%;max-width:${HALF}px;vertical-align:top;margin:0 ${GAP / 4}px ${GAP}px ${GAP / 4}px;">${linked(
      imgTag(emailImageUrl(img.url, HALF), img.alt, HALF, 16),
      galleryHref(img, siteUrl),
    )}${caption(img.caption)}</div>`;
    const before = i === 0 ? "" : i % 2 === 0 ? `<!--[if mso]></td></tr><tr><td width="${HALF}" valign="top"><![endif]-->` : `<!--[if mso]></td><td width="${HALF}" valign="top"><![endif]-->`;
    return before + cell;
  });
  const inner =
    `<!--[if mso]><table role="presentation" border="0" cellpadding="0" cellspacing="0" width="${CONTENT}"><tr><td width="${HALF}" valign="top"><![endif]-->` +
    cells.join("") +
    `<!--[if mso]></td></tr></table><![endif]-->`;
  return `<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:0 0 ${20 - GAP}px 0;font-size:0;line-height:0;">${inner}</td></tr></table>`;
}

function buttonHtml(label: string, url: string): string {
  return `<table role="presentation" border="0" cellpadding="0" cellspacing="0">
        <tr><td align="center" bgcolor="${C.burgundy}" style="border-radius:999px;background:${C.burgundy};">
          <a href="${esc(url)}" target="_blank" style="display:inline-block;padding:15px 32px;font-family:${SANS};font-size:16px;line-height:20px;font-weight:bold;color:${C.milk};text-decoration:none;border-radius:999px;">${esc(label)}</a>
        </td></tr>
      </table>`;
}

function blockHtml(b: Block, firstHeading: boolean, siteUrl: string): string {
  switch (b.type) {
    case "heading":
      return firstHeading
        ? row(`<h1 style="margin:0;font-family:${HEAD};font-size:28px;line-height:34px;font-weight:bold;color:${C.brown};">${esc(b.text)}</h1>`, 16)
        : row(`<h2 style="margin:0;font-family:${HEAD};font-size:22px;line-height:28px;font-weight:bold;color:${C.brown};">${esc(b.text)}</h2>`, 12);
    case "text":
      return paragraphs(b.text)
        .map((lines) => `<p style="margin:0 0 16px 0;font-family:${SANS};font-size:16px;line-height:24px;color:${C.brown};">${lines.map(inlineHtml).join("<br>")}</p>`)
        .join("\n      ");
    case "image": {
      if (!isHttpsUrl(b.url)) return "";
      const href = b.link && isSafeLink(b.link) ? b.link : "";
      return row(linked(imgTag(emailImageUrl(b.url, CONTENT), b.alt, CONTENT, 16), href));
    }
    case "gallery": {
      const images = shownImages(b.images);
      return images.length ? galleryHtml(images, b.layout, siteUrl) : "";
    }
    case "button":
      return b.label && isSafeLink(b.url) ? row(buttonHtml(b.label, b.url), 24) : "";
  }
}

/* ── Plain text ───────────────────────────────────────────────────────────── */

function inlineText(text: string): string {
  return parseInline(text)
    .map((r) => (r.href && r.href !== r.text ? `${r.text} (${r.href.replace(/^mailto:/, "")})` : r.text))
    .join("");
}

function imageText(alt: string, captionText: string, href: string): string {
  const label = captionText || alt || "Image";
  return href ? `[${label}] ${href}` : `[${label}]`;
}

function blockText(b: Block, siteUrl: string): string {
  switch (b.type) {
    case "heading":
      return b.text.toUpperCase();
    case "text":
      return paragraphs(b.text).map((lines) => lines.map(inlineText).join("\n")).join("\n\n");
    case "image":
      return isHttpsUrl(b.url) ? imageText(b.alt, "", b.link && isSafeLink(b.link) ? b.link : "") : "";
    case "gallery":
      return shownImages(b.images).map((img) => imageText(img.alt, img.caption, galleryHref(img, siteUrl))).join("\n");
    case "button":
      return b.label && isSafeLink(b.url) ? `${b.label}: ${b.url}` : "";
  }
}

/* ── Public ───────────────────────────────────────────────────────────────── */

export interface RenderedUpdate {
  subject: string;
  html: string;
  text: string;
}

/** Empty blocks are left out; invalid URLs are never linked (validateUpdate reports them). */
export function renderUpdate(content: UpdateContent, opts: RenderOptions): RenderedUpdate {
  const unsubscribeUrl = opts.unsubscribeUrl ?? RESEND_UNSUBSCRIBE_PLACEHOLDER;
  const blocks = content.blocks.filter((b) => !isEmptyBlock(b));
  const firstHeadingId = blocks.find((b) => b.type === "heading")?.id;

  const cardHtml = blocks
    .map((b) => blockHtml(b, b.id === firstHeadingId, opts.siteUrl))
    .filter(Boolean)
    .join("\n      ");

  const html = renderFrame({
    siteUrl: opts.siteUrl,
    preheader: content.previewText,
    title: content.subject || "Cozi Handmade",
    cardHtml,
    unsubscribeUrl,
  });

  const body = blocks.map((b) => blockText(b, opts.siteUrl)).filter(Boolean);
  const text = [...body.flatMap((t) => [t, ""]), ...footerTextLines(opts.siteUrl, unsubscribeUrl)].join("\n");

  return { subject: content.subject, html, text };
}
