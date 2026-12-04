// "Updates" renderer (lib/updates/render.ts) and block model (lib/updates/blocks.ts).
// Pure functions: no network, no database.
import { describe, it, expect } from "vitest";
import { emailImageUrl, renderUpdate, RESEND_UNSUBSCRIBE_PLACEHOLDER } from "@/lib/updates/render";
import { normalizeBlocks, normalizeContent, parseInline, validateUpdate, type Block, type UpdateContent } from "@/lib/updates/blocks";

const SITE = "https://cozihandmade.com";
const CLD = "https://res.cloudinary.com/demo/image/upload/v1/updates";

function content(blocks: Block[], extra: Partial<UpdateContent> = {}): UpdateContent {
  return { subject: "New in", previewText: "Fresh from the studio", blocks, ...extra };
}
const render = (blocks: Block[], extra?: Partial<UpdateContent>) => renderUpdate(content(blocks, extra), { siteUrl: SITE });

/** Email-client safety rules every rendered email must meet. */
function expectClientSafe(html: string) {
  expect(html).not.toMatch(/<style|<script|display:\s*flex|display:\s*grid|position:\s*(absolute|fixed)|@keyframes|animation:/i);
  expect(html).toContain("max-width:600px");
  // every image is absolute https
  for (const [, src] of html.matchAll(/<img[^>]*src="([^"]+)"/g)) expect(src).toMatch(/^https:\/\//);
}

describe("blocks → HTML/text: each block type", () => {
  it("heading: first is an h1, later ones h2, text escaped; plain text in capitals", () => {
    const r = render([
      { id: "h1", type: "heading", text: "Winter <collection>" },
      { id: "h2", type: "heading", text: "Also new" },
    ]);
    expect(r.html).toMatch(/<h1[^>]*>Winter &lt;collection&gt;<\/h1>/);
    expect(r.html).toMatch(/<h2[^>]*>Also new<\/h2>/);
    expect(r.text).toContain("WINTER <COLLECTION>");
    expectClientSafe(r.html);
  });

  it("text: paragraphs, line breaks, **bold** and [links](https://…)", () => {
    const r = render([
      { id: "t", type: "text", text: "Hello **you**.\nSecond line\n\nSee [the shop](https://cozihandmade.com/products) now." },
    ]);
    expect(r.html).toContain("Hello <strong");
    expect(r.html).toContain(">you</strong>.<br>Second line</p>");
    expect(r.html).toMatch(/<a href="https:\/\/cozihandmade\.com\/products"[^>]*color:#8B2035[^>]*>the shop<\/a>/);
    expect((r.html.match(/<p style="margin:0 0 16px 0;/g) ?? []).length).toBe(2);
    expect(r.text).toContain("Hello you.\nSecond line");
    expect(r.text).toContain("See the shop (https://cozihandmade.com/products) now.");
    expect(r.text).not.toContain("**");
  });

  it("text: escapes HTML and never links an unsafe URL (validation reports it)", () => {
    const blocks: Block[] = [{ id: "t", type: "text", text: "<script>x</script> [click](javascript:alert(1))" }];
    const r = render(blocks);
    expect(r.html).toContain("&lt;script&gt;x&lt;/script&gt;");
    expect(r.html).not.toMatch(/href="javascript:/i); // left as literal text, never a link
    expect(r.html).toContain("[click](javascript:alert(1))");
    expect(r.html).not.toContain("<script>");
    expect(validateUpdate(content(blocks)).errors.map((e) => e.message).join()).toMatch(/must start with https/);
  });

  it("image: absolute Cloudinary URL sized for email, alt text, optional link", () => {
    const linked = render([{ id: "i", type: "image", url: `${CLD}/a.jpg`, alt: "Blue scarf", link: "https://cozihandmade.com/products/scarf" }]);
    expect(linked.html).toContain(`src="https://res.cloudinary.com/demo/image/upload/c_limit,w_1072,q_auto/v1/updates/a.jpg"`);
    expect(linked.html).toContain('alt="Blue scarf"');
    expect(linked.html).toMatch(/<a href="https:\/\/cozihandmade\.com\/products\/scarf"[^>]*><img/);
    expect(linked.text).toContain("[Blue scarf] https://cozihandmade.com/products/scarf");
    expectClientSafe(linked.html);

    const plain = render([{ id: "i", type: "image", url: `${CLD}/a.jpg`, alt: "Blue scarf", link: "" }]);
    expect(plain.html).not.toMatch(/<a [^>]*><img/);
  });

  it("button: bulletproof table cell in burgundy with milk text", () => {
    const r = render([{ id: "b", type: "button", label: "Shop now", url: "https://cozihandmade.com/products" }]);
    expect(r.html).toMatch(/<td align="center" bgcolor="#8B2035"[^>]*>\s*<a href="https:\/\/cozihandmade\.com\/products"[^>]*color:#F5F4F0[^>]*>Shop now<\/a>/);
    expect(r.text).toContain("Shop now: https://cozihandmade.com/products");
  });
});

describe("gallery/carousel → static image grid", () => {
  const images = [1, 2, 3].map((n) => ({
    url: `${CLD}/g${n}.jpg`,
    alt: `Piece ${n}`,
    caption: n === 1 ? "Cosy hat" : "",
    link: n === 2 ? "https://cozihandmade.com/products/two" : "",
  }));

  it("grid: two-column cells that wrap on phones, Outlook ghost table, every image linked", () => {
    const r = render([{ id: "g", type: "gallery", layout: "grid", images }]);
    const cells = r.html.match(/<div style="display:inline-block;width:100%;max-width:260px;/g) ?? [];
    expect(cells).toHaveLength(3);
    expect(r.html).toContain("<!--[if mso]><table");
    expect(r.html).toContain('<!--[if mso]></td></tr><tr><td width="260"'); // row break after 2
    // each image is wrapped in a link: its own, or the shop
    const links = [...r.html.matchAll(/<a href="([^"]+)"[^>]*><img[^>]*alt="Piece (\d)"/g)].map((m) => [m[2], m[1]]);
    expect(links).toEqual([["1", SITE], ["2", "https://cozihandmade.com/products/two"], ["3", SITE]]);
    expect(r.html).toContain("c_limit,w_520,q_auto");
    expect(r.html).toContain(">Cosy hat</p>");
    expectClientSafe(r.html);
    // no carousel machinery
    expect(r.html).not.toMatch(/overflow-x|scroll-snap|:checked|<input|onclick/i);
    expect(r.text).toContain(`[Cosy hat] ${SITE}`);
    expect(r.text).toContain("[Piece 2] https://cozihandmade.com/products/two");
  });

  it("stack: full-width images one under another", () => {
    const r = render([{ id: "g", type: "gallery", layout: "stack", images }]);
    expect(r.html).not.toContain("display:inline-block");
    expect((r.html.match(/<img[^>]*width="536"/g) ?? []).length).toBe(3);
  });

  it("a single image renders full width even in grid layout", () => {
    const r = render([{ id: "g", type: "gallery", layout: "grid", images: [images[0]] }]);
    expect(r.html).not.toContain("display:inline-block");
    expect(r.html).toMatch(/<img[^>]*width="536"[^>]*alt="Piece 1"/);
  });

  it("skips gallery images without a usable URL", () => {
    const r = render([{ id: "g", type: "gallery", layout: "grid", images: [images[0], { ...images[1], url: "" }, { ...images[2], url: "http://insecure.example/x.jpg" }] }]);
    expect((r.html.match(/<img[^>]*alt="Piece/g) ?? []).length).toBe(1);
  });
});

describe("missing alt text", () => {
  it("renders alt=\"\" (never a missing attribute) and warns, without blocking the send", () => {
    const blocks: Block[] = [
      { id: "i", type: "image", url: `${CLD}/a.jpg`, alt: "", link: "" },
      { id: "g", type: "gallery", layout: "grid", images: [{ url: `${CLD}/b.jpg`, alt: "", caption: "", link: "" }] },
    ];
    const r = render(blocks);
    for (const img of r.html.match(/<img [^>]*>/g)!.filter((t) => !t.includes("email-logo"))) {
      expect(img).toContain('alt=""');
    }
    expect(r.text).toContain("[Image]");
    const v = validateUpdate(content(blocks));
    expect(v.errors).toEqual([]);
    expect(v.warnings.filter((w) => /alt text/.test(w.message))).toHaveLength(2);
  });
});

describe("empty blocks", () => {
  const empty: Block[] = [
    { id: "a", type: "heading", text: "  " },
    { id: "b", type: "text", text: "\n\n" },
    { id: "c", type: "image", url: "", alt: "", link: "" },
    { id: "d", type: "gallery", layout: "grid", images: [] },
    { id: "e", type: "button", label: "", url: "" },
  ];

  it("are left out of the email", () => {
    const withContent = render([...empty, { id: "t", type: "text", text: "Only this." }]);
    const onlyText = render([{ id: "t", type: "text", text: "Only this." }]);
    expect(withContent.html).toBe(onlyText.html);
    expect(withContent.text).toBe(onlyText.text);
  });

  it("are warnings; an email with nothing in it is an error", () => {
    const v = validateUpdate(content(empty));
    expect(v.warnings.filter((w) => /empty/.test(w.message))).toHaveLength(5);
    expect(v.errors.map((e) => e.message)).toContain("Add some content: every block is empty.");
    expectClientSafe(render(empty).html);
  });

  it("a half-filled button is an error, not silently dropped", () => {
    const v = validateUpdate(content([{ id: "e", type: "button", label: "Shop", url: "" }]));
    expect(v.errors.some((e) => e.blockId === "e")).toBe(true);
  });
});

describe("frame, footer and unsubscribe", () => {
  const blocks: Block[] = [{ id: "t", type: "text", text: "Hi" }];

  it("matches the brand shell: logo header, preheader, address, Resend unsubscribe placeholder", () => {
    const r = render(blocks);
    expect(r.html).toContain(`src="${SITE}/brand/email-logo.png"`);
    expect(r.html).toContain('alt="Cozi Handmade"');
    expect(r.html).toContain("Fresh from the studio"); // preheader
    expect(r.html).toContain("<title>New in</title>");
    expect(r.html).toContain("5B Belmayne Avenue");
    expect(r.html).toContain(`href="${RESEND_UNSUBSCRIBE_PLACEHOLDER}"`);
    expect(r.text).toContain(`Unsubscribe: ${RESEND_UNSUBSCRIBE_PLACEHOLDER}`);
    expect(r.text).toContain("5B Belmayne Avenue");
  });

  it("uses a given unsubscribe URL instead (test sends)", () => {
    const r = renderUpdate(content(blocks), { siteUrl: SITE, unsubscribeUrl: "#" });
    expect(r.html).not.toContain("RESEND_UNSUBSCRIBE_URL");
    expect(r.html).toContain('href="#"');
  });

  it("requires a subject", () => {
    expect(validateUpdate(content(blocks, { subject: "" })).errors.map((e) => e.message)).toContain("Add a subject line.");
  });
});

describe("normalising untrusted input", () => {
  it("drops unknown block types, coerces fields, caps sizes", () => {
    const blocks = normalizeBlocks([
      { id: "ok", type: "heading", text: "  Hello\n world " },
      { type: "video", url: "x" },
      null,
      { id: "<bad id>", type: "gallery", layout: "carousel", images: [{ url: 5, alt: "a" }, "nope"] },
    ]);
    expect(blocks).toHaveLength(2);
    expect(blocks[0]).toEqual({ id: "ok", type: "heading", text: "Hello world" });
    expect(blocks[1]).toMatchObject({ type: "gallery", layout: "grid", images: [{ url: "", alt: "a", caption: "", link: "" }] });
    expect(blocks[1].id).not.toBe("<bad id>");
    expect(normalizeBlocks(Array.from({ length: 80 }, () => ({ type: "text", text: "x" })))).toHaveLength(50);
    expect(normalizeContent({ subject: "s".repeat(500) }).subject).toHaveLength(200);
  });

  it("parses bold and links into runs", () => {
    expect(parseInline("a **b** [c **d**](https://x.ie)")).toEqual([
      { text: "a ", bold: false, href: undefined },
      { text: "b", bold: true, href: undefined },
      { text: " ", bold: false, href: undefined },
      { text: "c ", bold: false, href: "https://x.ie" },
      { text: "d", bold: true, href: "https://x.ie" },
    ]);
  });

  it("only resizes Cloudinary URLs", () => {
    expect(emailImageUrl("https://example.com/a.jpg", 100)).toBe("https://example.com/a.jpg");
    expect(emailImageUrl(`${CLD}/a.jpg`, 100)).toContain("/upload/c_limit,w_200,q_auto/");
  });

  it("keeps JPG/PNG/GIF and delivers every other format as JPG", () => {
    for (const ext of ["jpg", "jpeg", "png", "gif", "PNG"]) {
      expect(emailImageUrl(`${CLD}/a.${ext}`, 100)).toMatch(new RegExp(`/a\\.${ext}$`));
    }
    for (const ext of ["heic", "HEIC", "heif", "webp", "avif", "tiff"]) {
      expect(emailImageUrl(`${CLD}/a.${ext}`, 100)).toMatch(/\/upload\/c_limit,w_200,q_auto\/.*\/a\.jpg$/);
    }
    expect(emailImageUrl(`${CLD}/no-extension`, 100)).toMatch(/\/no-extension\.jpg$/);
  });
});
