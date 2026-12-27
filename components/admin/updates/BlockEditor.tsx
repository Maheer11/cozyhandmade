"use client";

// The block list of the Updates editor: add, edit, delete and reorder blocks.
// Reordering: drag the ⠿ handle (native HTML drag and drop, no library), or
// use the ↑/↓ buttons (also Arrow keys on the focused handle) on keyboards
// and touch screens, where native drag is unreliable.

import { useRef, useState } from "react";
import {
  emptyBlock,
  emptyGalleryImage,
  LIMITS,
  type Block,
  type BlockType,
  type GalleryImage,
  type Issue,
  type UpdateImage,
} from "@/lib/updates/blocks";
import { IMAGE_ACCEPT, uploadToCloudinary } from "@/lib/cloudinary-upload";
import { deliveryImageUrl } from "@/lib/updates/image-url";

const INPUT =
  "w-full px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-gray-300 disabled:bg-gray-50";
const SMALL_BTN =
  "px-2.5 py-1.5 text-xs font-medium text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors disabled:opacity-40";

const TYPES: { type: BlockType; label: string }[] = [
  { type: "heading", label: "Heading" },
  { type: "text", label: "Text" },
  { type: "image", label: "Image" },
  { type: "gallery", label: "Gallery" },
  { type: "button", label: "Button" },
];
const LABEL = Object.fromEntries(TYPES.map((t) => [t.type, t.label])) as Record<BlockType, string>;

function move<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || to >= list.length) return list;
  const next = list.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/* ── Rich text (bold + links) ─────────────────────────────────────────────── */

function TextField({ id, value, onChange, disabled }: { id: string; value: string; onChange: (v: string) => void; disabled: boolean }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("https://");
  const selection = useRef<[number, number]>([0, 0]);

  function wrap(before: string, after: string, placeholder: string) {
    const el = ref.current;
    if (!el) return;
    const [start, end] = linkOpen ? selection.current : [el.selectionStart, el.selectionEnd];
    const selected = value.slice(start, end) || placeholder;
    const next = value.slice(0, start) + before + selected + after + value.slice(end);
    onChange(next.slice(0, LIMITS.text));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + selected.length);
    });
  }

  function openLink() {
    const el = ref.current;
    if (el) selection.current = [el.selectionStart, el.selectionEnd];
    setLinkUrl("https://");
    setLinkOpen(true);
  }

  function addLink() {
    const url = linkUrl.trim();
    if (!/^(https:\/\/[^\s)]+|mailto:[^\s)]+@[^\s)]+)$/.test(url)) return;
    wrap("[", `](${url})`, "link text");
    setLinkOpen(false);
  }

  return (
    <div>
      <div className="flex items-center gap-1.5 mb-1.5">
        <button type="button" className={SMALL_BTN} disabled={disabled} onClick={() => wrap("**", "**", "bold text")} aria-label="Bold">
          <strong>B</strong>
        </button>
        <button type="button" className={SMALL_BTN} disabled={disabled} onClick={openLink} aria-label="Add link">
          Link
        </button>
        <span className="text-xs text-gray-400 ml-1">Select text, then press B or Link. A blank line starts a new paragraph.</span>
      </div>
      {linkOpen && (
        <div className="flex items-center gap-2 mb-2">
          <input
            className={INPUT}
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") { e.preventDefault(); addLink(); }
              if (e.key === "Escape") setLinkOpen(false);
            }}
            aria-label="Link URL"
            autoFocus
          />
          <button type="button" className={SMALL_BTN} onClick={addLink}>Add</button>
          <button type="button" className={SMALL_BTN} onClick={() => setLinkOpen(false)}>Cancel</button>
        </div>
      )}
      <textarea
        id={id}
        ref={ref}
        className={`${INPUT} min-h-30 font-mono`}
        value={value}
        disabled={disabled}
        maxLength={LIMITS.text}
        onChange={(e) => onChange(e.target.value)}
        aria-label="Text"
      />
    </div>
  );
}

/* ── Image (upload or URL, alt, link) ─────────────────────────────────────── */

function ImageFields<T extends UpdateImage>({
  value,
  onChange,
  disabled,
  extra,
}: {
  value: T;
  onChange: (v: T) => void;
  disabled: boolean;
  extra?: React.ReactNode;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    setProgress(0);
    const r = await uploadToCloudinary(file, setProgress);
    setProgress(null);
    if ("url" in r) onChange({ ...value, url: r.url });
    else setError(r.error);
  }

  return (
    <div className="flex gap-4">
      <div className="relative w-24 h-24 shrink-0 rounded-lg border-2 border-dashed border-gray-300 overflow-hidden bg-gray-50">
        {value.url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={deliveryImageUrl(value.url, 96)} alt="" className="w-full h-full object-cover" />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center text-xs text-gray-400">No image</span>
        )}
        {progress !== null && (
          <span className="absolute inset-0 bg-white/90 flex items-center justify-center text-xs font-medium text-gray-700">{progress}%</span>
        )}
      </div>
      <div className="flex-1 space-y-2 min-w-0">
        <div className="flex items-center gap-2">
          <button type="button" className={SMALL_BTN} disabled={disabled || progress !== null} onClick={() => fileRef.current?.click()}>
            {value.url ? "Replace image" : "Upload image"}
          </button>
          <input ref={fileRef} type="file" accept={IMAGE_ACCEPT} className="hidden" onChange={onFile} />
          <input
            className={INPUT}
            placeholder="…or paste an https:// image URL"
            value={value.url}
            disabled={disabled}
            onChange={(e) => onChange({ ...value, url: e.target.value.trim() })}
            aria-label="Image URL"
          />
        </div>
        {error && <p className="text-xs text-red-600">{error}</p>}
        <input
          className={INPUT}
          placeholder="Alt text: what the image shows (read aloud, shown when images are off)"
          value={value.alt}
          disabled={disabled}
          onChange={(e) => onChange({ ...value, alt: e.target.value })}
          aria-label="Alt text"
        />
        <input
          className={INPUT}
          placeholder="Link (optional): https://…"
          value={value.link}
          disabled={disabled}
          onChange={(e) => onChange({ ...value, link: e.target.value.trim() })}
          aria-label="Image link"
        />
        {extra}
      </div>
    </div>
  );
}

/* ── Gallery ──────────────────────────────────────────────────────────────── */

function GalleryFields({
  block,
  onChange,
  disabled,
}: {
  block: Extract<Block, { type: "gallery" }>;
  onChange: (b: Block) => void;
  disabled: boolean;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const set = (images: GalleryImage[]) => onChange({ ...block, images });

  async function onFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []).slice(0, LIMITS.galleryImages - block.images.length);
    e.target.value = "";
    if (!files.length) return;
    setError(null);
    const added: GalleryImage[] = [];
    for (const [n, file] of files.entries()) {
      const r = await uploadToCloudinary(file, (p) => setUploading(`Uploading ${n + 1} of ${files.length}: ${p}%`));
      if ("url" in r) added.push({ ...emptyGalleryImage(), url: r.url });
      else setError(r.error);
    }
    setUploading(null);
    set([...block.images, ...added]);
  }

  const full = block.images.length >= LIMITS.galleryImages;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <label className="text-sm text-gray-700 flex items-center gap-2">
          In the email:
          <select
            className="px-2 py-1.5 rounded-lg border border-gray-300 text-sm bg-white"
            value={block.layout}
            disabled={disabled}
            onChange={(e) => onChange({ ...block, layout: e.target.value === "stack" ? "stack" : "grid" })}
          >
            <option value="grid">2-column grid (1 column on phones)</option>
            <option value="stack">Stacked, full width</option>
          </select>
        </label>
        <span className="text-xs text-gray-400">Images without a link point to the shop.</span>
      </div>

      {block.images.map((img, i) => (
        <div key={i} className="rounded-lg border border-gray-200 p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-gray-500">Image {i + 1}</span>
            <div className="flex gap-1">
              <button type="button" className={SMALL_BTN} disabled={disabled || i === 0} onClick={() => set(move(block.images, i, i - 1))} aria-label={`Move image ${i + 1} up`}>↑</button>
              <button type="button" className={SMALL_BTN} disabled={disabled || i === block.images.length - 1} onClick={() => set(move(block.images, i, i + 1))} aria-label={`Move image ${i + 1} down`}>↓</button>
              <button type="button" className={SMALL_BTN} disabled={disabled} onClick={() => set(block.images.filter((_, n) => n !== i))} aria-label={`Remove image ${i + 1}`}>Remove</button>
            </div>
          </div>
          <ImageFields
            value={img}
            disabled={disabled}
            onChange={(v) => set(block.images.map((x, n) => (n === i ? v : x)))}
            extra={
              <input
                className={INPUT}
                placeholder="Caption (optional)"
                value={img.caption}
                disabled={disabled}
                onChange={(e) => set(block.images.map((x, n) => (n === i ? { ...x, caption: e.target.value } : x)))}
                aria-label="Caption"
              />
            }
          />
        </div>
      ))}

      <div className="flex items-center gap-2">
        <button type="button" className={SMALL_BTN} disabled={disabled || full || !!uploading} onClick={() => fileRef.current?.click()}>
          Upload images
        </button>
        <button type="button" className={SMALL_BTN} disabled={disabled || full} onClick={() => set([...block.images, emptyGalleryImage()])}>
          Add by URL
        </button>
        <input ref={fileRef} type="file" accept={IMAGE_ACCEPT} multiple className="hidden" onChange={onFiles} />
        {uploading && <span className="text-xs text-gray-500">{uploading}</span>}
        {full && <span className="text-xs text-gray-400">Up to {LIMITS.galleryImages} images.</span>}
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}

/* ── One block's fields ───────────────────────────────────────────────────── */

function Fields({ block, onChange, disabled }: { block: Block; onChange: (b: Block) => void; disabled: boolean }) {
  switch (block.type) {
    case "heading":
      return (
        <input
          className={`${INPUT} text-base font-semibold`}
          placeholder="Heading"
          value={block.text}
          disabled={disabled}
          maxLength={LIMITS.short}
          onChange={(e) => onChange({ ...block, text: e.target.value })}
          aria-label="Heading"
        />
      );
    case "text":
      return <TextField id={`text-${block.id}`} value={block.text} disabled={disabled} onChange={(text) => onChange({ ...block, text })} />;
    case "image":
      return <ImageFields value={block} disabled={disabled} onChange={(v) => onChange(v)} />;
    case "gallery":
      return <GalleryFields block={block} disabled={disabled} onChange={onChange} />;
    case "button":
      return (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            className={INPUT}
            placeholder="Label, e.g. Shop the collection"
            value={block.label}
            disabled={disabled}
            maxLength={80}
            onChange={(e) => onChange({ ...block, label: e.target.value })}
            aria-label="Button label"
          />
          <input
            className={INPUT}
            placeholder="https://cozihandmade.com/…"
            value={block.url}
            disabled={disabled}
            onChange={(e) => onChange({ ...block, url: e.target.value.trim() })}
            aria-label="Button URL"
          />
        </div>
      );
  }
}

/* ── The list ─────────────────────────────────────────────────────────────── */

export default function BlockEditor({
  blocks,
  onChange,
  disabled,
  issues,
}: {
  blocks: Block[];
  onChange: (blocks: Block[]) => void;
  disabled: boolean;
  /** Errors and warnings from the server, matched to blocks by id. */
  issues: { errors: Issue[]; warnings: Issue[] };
}) {
  const cards = useRef<Record<string, HTMLDivElement | null>>({});
  const [dragId, setDragId] = useState<string | null>(null);
  /** Insertion point while dragging: the index the block would land before. */
  const [dropAt, setDropAt] = useState<number | null>(null);

  const update = (i: number, b: Block) => onChange(blocks.map((x, n) => (n === i ? b : x)));
  const add = (type: BlockType) => onChange([...blocks, emptyBlock(type)].slice(0, LIMITS.blocks));

  function drop() {
    if (dragId !== null && dropAt !== null) {
      const from = blocks.findIndex((b) => b.id === dragId);
      const to = dropAt > from ? dropAt - 1 : dropAt;
      onChange(move(blocks, from, to));
    }
    setDragId(null);
    setDropAt(null);
  }

  return (
    <div>
      {blocks.length === 0 && (
        <p className="text-sm text-gray-500 border border-dashed border-gray-300 rounded-xl p-6 text-center">
          No blocks yet. Add a heading, some text or an image below.
        </p>
      )}

      <ol className="space-y-3" aria-label="Email blocks">
        {blocks.map((block, i) => {
          const errs = issues.errors.filter((x) => x.blockId === block.id);
          const warns = issues.warnings.filter((x) => x.blockId === block.id);
          return (
            <li key={block.id}>
              {dropAt === i && dragId && <div className="h-1 rounded bg-burgundy mb-2" aria-hidden />}
              <div
                ref={(el) => { cards.current[block.id] = el; }}
                data-testid={`block-${block.type}`}
                className={`bg-white rounded-xl border p-4 ${errs.length ? "border-red-300" : "border-gray-200"} ${dragId === block.id ? "opacity-50" : ""}`}
                onDragOver={(e) => {
                  if (!dragId) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  const r = e.currentTarget.getBoundingClientRect();
                  setDropAt(e.clientY > r.top + r.height / 2 ? i + 1 : i);
                }}
                onDrop={(e) => { e.preventDefault(); drop(); }}
              >
                <div className="flex items-center gap-2 mb-3">
                  <button
                    type="button"
                    draggable={!disabled}
                    disabled={disabled}
                    className="cursor-grab active:cursor-grabbing px-1.5 py-1 rounded text-gray-400 hover:text-gray-700 hover:bg-gray-100 disabled:cursor-default"
                    aria-label={`Drag to reorder ${LABEL[block.type]} block ${i + 1}. Arrow keys move it.`}
                    title="Drag to reorder"
                    onDragStart={(e) => {
                      setDragId(block.id);
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", block.id);
                      const card = cards.current[block.id];
                      if (card) e.dataTransfer.setDragImage(card, 24, 24);
                    }}
                    onDragEnd={() => { setDragId(null); setDropAt(null); }}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowUp" && i > 0) { e.preventDefault(); onChange(move(blocks, i, i - 1)); }
                      if (e.key === "ArrowDown" && i < blocks.length - 1) { e.preventDefault(); onChange(move(blocks, i, i + 1)); }
                    }}
                  >
                    <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden>
                      <circle cx="4" cy="3" r="1.3" /><circle cx="10" cy="3" r="1.3" />
                      <circle cx="4" cy="7" r="1.3" /><circle cx="10" cy="7" r="1.3" />
                      <circle cx="4" cy="11" r="1.3" /><circle cx="10" cy="11" r="1.3" />
                    </svg>
                  </button>
                  <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">{LABEL[block.type]}</span>
                  <div className="ml-auto flex gap-1">
                    <button type="button" className={SMALL_BTN} disabled={disabled || i === 0} onClick={() => onChange(move(blocks, i, i - 1))} aria-label={`Move ${LABEL[block.type]} block ${i + 1} up`}>↑</button>
                    <button type="button" className={SMALL_BTN} disabled={disabled || i === blocks.length - 1} onClick={() => onChange(move(blocks, i, i + 1))} aria-label={`Move ${LABEL[block.type]} block ${i + 1} down`}>↓</button>
                    <button type="button" className={SMALL_BTN} disabled={disabled} onClick={() => onChange(blocks.filter((_, n) => n !== i))} aria-label={`Delete ${LABEL[block.type]} block ${i + 1}`}>Delete</button>
                  </div>
                </div>
                <Fields block={block} disabled={disabled} onChange={(b) => update(i, b)} />
                {(errs.length > 0 || warns.length > 0) && (
                  <ul className="mt-2 space-y-0.5">
                    {errs.map((x, n) => <li key={`e${n}`} className="text-xs text-red-600">{x.message}</li>)}
                    {warns.map((x, n) => <li key={`w${n}`} className="text-xs text-amber-700">{x.message}</li>)}
                  </ul>
                )}
              </div>
            </li>
          );
        })}
        {dropAt === blocks.length && dragId && (
          <li aria-hidden onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); drop(); }}>
            <div className="h-1 rounded bg-burgundy" />
          </li>
        )}
      </ol>

      {!disabled && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-sm text-gray-500 mr-1">Add block:</span>
          {TYPES.map((t) => (
            <button
              key={t.type}
              type="button"
              className="px-3 py-1.5 text-sm font-medium text-gray-700 bg-white border border-gray-300 hover:bg-gray-50 rounded-lg transition-colors disabled:opacity-40"
              disabled={blocks.length >= LIMITS.blocks}
              onClick={() => add(t.type)}
            >
              + {t.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
