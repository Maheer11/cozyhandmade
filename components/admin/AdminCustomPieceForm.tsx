"use client";

// Add or edit a custom piece (/admin/custom-pieces). Same look and the same
// Cloudinary upload as the other admin forms. Saving goes through
// /api/admin/custom-pieces*, which checks everything again.

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { CUSTOM_PIECE_TABS } from "@/config/custom-pieces";
import { IMAGE_ACCEPT, uploadToCloudinary } from "@/lib/cloudinary-upload";
import { CUSTOM_PIECE_ALT_MAX, CUSTOM_PIECE_NAME_MAX, slugifyPieceName, type CustomPieceRow } from "@/lib/custom-pieces";

/** Cloudinary resizes and converts (HEIC → a web format) when the photo is shown. */
function optimizeCloudinaryUrl(url: string): string {
  return url.replace("/upload/", "/upload/f_auto,q_auto,w_1600,c_limit/");
}

const INPUT = "w-full px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-gray-300";
const SMALL_BUTTON = "px-3 py-1.5 text-xs font-medium text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors w-fit";

export default function AdminCustomPieceForm({ piece, nextOrder = 0 }: { piece?: CustomPieceRow; nextOrder?: number }) {
  const isEdit = !!piece;
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState(piece?.name ?? "");
  const [tab, setTab] = useState(piece?.tab ?? CUSTOM_PIECE_TABS[0]);
  const [image, setImage] = useState(piece?.image ?? "");
  const [imageAlt, setImageAlt] = useState(piece?.image_alt ?? "");
  const [order, setOrder] = useState(String(piece?.display_order ?? nextOrder));

  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadError(null);
    setProgress(0);
    setUploading(true);
    const result = await uploadToCloudinary(file, setProgress, "custom-pieces");
    if ("url" in result) setImage(optimizeCloudinaryUrl(result.url));
    else setUploadError(result.error);
    setUploading(false);
    setProgress(0);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim()) return setError("Give the piece a name.");
    if (image && !imageAlt.trim()) return setError("Describe the photo (for people who can't see it).");

    setSaving(true);
    const res = await fetch(isEdit ? `/api/admin/custom-pieces/${piece!.slug}` : "/api/admin/custom-pieces", {
      method: isEdit ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, tab, image, image_alt: imageAlt, display_order: parseInt(order, 10) || 0 }),
    }).catch(() => null);
    setSaving(false);

    if (!res?.ok) {
      const body = res ? await res.json().catch(() => ({})) : {};
      setError(body.error ?? "Something went wrong, please try again.");
      return;
    }
    router.push("/admin/custom-pieces");
    router.refresh();
  }

  const newSlug = slugifyPieceName(name);

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {error && (
        <div role="alert" className="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
          {error}
        </div>
      )}

      {isEdit && (
        <div className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-xs text-gray-500">
          Link: <span className="font-mono text-gray-700">/custom-order/{piece!.slug}</span> stays the same, so links
          already shared keep working.
        </div>
      )}

      <div>
        <label htmlFor="cp-name" className="block text-sm font-medium text-gray-700 mb-1">Name</label>
        <input
          id="cp-name"
          type="text"
          value={name}
          maxLength={CUSTOM_PIECE_NAME_MAX}
          onChange={(e) => setName(e.target.value)}
          className={INPUT}
          placeholder="e.g. Chunky throw"
        />
        {!isEdit && newSlug && (
          <p className="text-xs text-gray-400 mt-1.5">
            Link will be: <span className="font-mono">/custom-order/{newSlug}</span>
          </p>
        )}
      </div>

      <div>
        <label htmlFor="cp-tab" className="block text-sm font-medium text-gray-700 mb-1">Tab</label>
        <p className="text-xs text-gray-400 mb-1.5">Which filter it appears under in &ldquo;What shall we make for you?&rdquo;.</p>
        <select id="cp-tab" value={tab} onChange={(e) => setTab(e.target.value)} className={`${INPUT} max-w-xs bg-white`}>
          {CUSTOM_PIECE_TABS.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
      </div>

      <div>
        <span className="block text-sm font-medium text-gray-700 mb-1">
          Photo <span className="font-normal text-gray-400">(optional)</span>
        </span>
        <p className="text-xs text-gray-400 mb-2">
          Without a photo the piece shows as a plain colour block. A portrait or square photo works best.
        </p>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            aria-label={image ? "Change photo" : "Upload photo"}
            className="relative w-28 h-28 shrink-0 rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 overflow-hidden hover:border-gray-400 transition-colors"
          >
            {image ? (
              <Image src={image} alt="" fill sizes="112px" className="object-cover" />
            ) : (
              <span className="absolute inset-0 flex items-center justify-center text-gray-300">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                </svg>
              </span>
            )}
            {uploading && (
              <span className="absolute inset-0 bg-white/90 flex items-center justify-center text-xs font-medium text-gray-700">
                {progress}%
              </span>
            )}
          </button>
          <div className="flex flex-col gap-2">
            <button type="button" onClick={() => fileRef.current?.click()} className={SMALL_BUTTON}>
              {image ? "Change photo" : "Upload photo"}
            </button>
            {image && (
              <button type="button" onClick={() => { setImage(""); setImageAlt(""); }} className={SMALL_BUTTON}>
                Remove photo
              </button>
            )}
          </div>
        </div>
        <input ref={fileRef} type="file" accept={IMAGE_ACCEPT} className="hidden" onChange={handleFile} />
        {uploadError && <p className="text-xs text-red-600 mt-1.5">{uploadError}</p>}
      </div>

      {image && (
        <div>
          <label htmlFor="cp-alt" className="block text-sm font-medium text-gray-700 mb-1">Photo description</label>
          <p className="text-xs text-gray-400 mb-1.5">
            What the photo shows, read out to people who can&apos;t see it. e.g. &ldquo;A wine red chunky throw on a white sofa&rdquo;.
          </p>
          <input
            id="cp-alt"
            type="text"
            value={imageAlt}
            maxLength={CUSTOM_PIECE_ALT_MAX}
            onChange={(e) => setImageAlt(e.target.value)}
            className={INPUT}
          />
        </div>
      )}

      <div>
        <label htmlFor="cp-order" className="block text-sm font-medium text-gray-700 mb-1">Order</label>
        <p className="text-xs text-gray-400 mb-1.5">
          Lower numbers come first. The first four also fill the big photo tiles on the desktop homepage.
        </p>
        <input
          id="cp-order"
          type="number"
          min={0}
          max={9999}
          value={order}
          onChange={(e) => setOrder(e.target.value)}
          className="w-32 px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-gray-300"
        />
      </div>

      <div className="flex items-center gap-3 pt-2">
        <button
          type="submit"
          disabled={saving || uploading}
          className="px-6 py-2.5 rounded-lg text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          style={{ backgroundColor: "#8B2035" }}
        >
          {saving ? "Saving…" : isEdit ? "Save changes" : "Add piece"}
        </button>
        <button
          type="button"
          onClick={() => router.back()}
          className="px-6 py-2.5 rounded-lg text-sm font-medium text-gray-600 bg-gray-100 hover:bg-gray-200 transition-colors"
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
