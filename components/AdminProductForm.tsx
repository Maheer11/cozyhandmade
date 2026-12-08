"use client";

import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import type { DbProduct } from "@/lib/db-products";
import type { Category } from "@/lib/products";

interface FormState {
  productType: "regular" | "custom";
  name: string;
  price: string;
  original_price: string;
  category: string;
  description: string;
  details: string;
  tags: string;
  stock_quantity: string;
  in_stock: boolean;
  featured: boolean;
  show_on_homepage: boolean;
  is_handmade: boolean;
  shipping_weight_grams: string;
  image: string;
  images: string[];
  colors: string[];
  sizes: string[];
  variant_stock: Record<string, number>;
  variant_price: Record<string, number>;
  /** Option → photo URL from `images`; the product page gallery jumps to it. */
  variant_image: Record<string, string>;
  display_order: string;
}

function variantKey(color: string, size: string) {
  if (color && size) return `${color}|${size}`;
  if (color) return color;
  return size;
}

// Prefill for a product seeded from a Featured Piece item — same shape as the
// fields defaultState() would otherwise pull off a DbProduct, but sourced
// from featured_pieces instead. The admin still reviews and submits through
// this form (and its POST /api/admin/products route) like any other new
// product, so nothing bypasses the normal add-product path.
export interface ProductPrefill {
  name?: string;
  price?: string;
  description?: string;
  tags?: string;
  stock_quantity?: string;
  is_handmade?: boolean;
  shipping_weight_grams?: string;
  image?: string;
  images?: string[];
  colors?: string[];
  sizes?: string[];
  variant_price?: Record<string, number>;
}

function defaultState(product?: DbProduct, prefill?: ProductPrefill, categories?: Category[]): FormState {
  return {
    productType:    "regular",
    name:           product?.name           ?? prefill?.name ?? "",
    price:          product?.price.toString()         ?? prefill?.price ?? "",
    original_price: product?.original_price?.toString() ?? "",
    category:       product?.category       ?? categories?.[0]?.id ?? "",
    description:    product?.description    ?? prefill?.description ?? "",
    details:        product?.details?.join("\n")      ?? "",
    tags:           product?.tags?.join(", ")         ?? prefill?.tags ?? "",
    stock_quantity: product?.stock_quantity?.toString() ?? prefill?.stock_quantity ?? "0",
    in_stock:       product?.in_stock       ?? true,
    featured:       product?.featured       ?? false,
    show_on_homepage: product?.show_on_homepage ?? false,
    is_handmade:    product?.is_handmade    ?? prefill?.is_handmade ?? true,
    shipping_weight_grams: product?.shipping_weight_grams?.toString() ?? prefill?.shipping_weight_grams ?? "",
    image:          product?.image          ?? prefill?.image ?? "",
    images:         product?.images         ?? prefill?.images ?? [],
    colors:         product?.colors         ?? prefill?.colors ?? [],
    sizes:          product?.sizes          ?? prefill?.sizes ?? [],
    variant_stock:  (product?.variant_stock as Record<string, number>) ?? {},
    variant_price:  (product?.variant_price as Record<string, number>) ?? prefill?.variant_price ?? {},
    variant_image:  (product?.variant_image as Record<string, string> | undefined) ?? {},
    display_order:  "0",
  };
}

export default function AdminProductForm({ product, prefill, fromFeaturedPieceId, categories }: { product?: DbProduct; prefill?: ProductPrefill; fromFeaturedPieceId?: string; categories: Category[] }) {
  const isEdit = !!product;
  const router = useRouter();
  const fileRef  = useRef<HTMLInputElement>(null);
  const moreRef  = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState<FormState>(defaultState(product, prefill, categories));
  const [uploadingMain, setUploadingMain] = useState(false);
  const [uploadingMore, setUploadingMore] = useState(false);
  const [mainProgress,  setMainProgress]  = useState(0);
  const [moreProgress,  setMoreProgress]  = useState(0);
  const [mainImgError,  setMainImgError]  = useState<string | null>(null);
  const [moreImgError,  setMoreImgError]  = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (k: keyof FormState, v: string | boolean | string[] | Record<string, number> | Record<string, string>) =>
    setForm((f) => ({ ...f, [k]: v }));

  /* ── Image upload helpers ──
     Cloudinary stores the raw original upload (phone photos can be 5-20MB).
     Inserting a delivery transformation into the returned URL — auto format,
     auto quality, capped width — keeps the stored URL itself small, instead
     of every viewer having to transcode the full-size original on first load. */
  function optimizeCloudinaryUrl(url: string): string {
    return url.replace("/upload/", "/upload/f_auto,q_auto,w_1600,c_limit/");
  }

  function uploadFile(file: File, onProgress: (pct: number) => void): Promise<string | null> {
    return new Promise((resolve) => {
      const cloudName    = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
      const uploadPreset = process.env.NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET;

      if (!cloudName || !uploadPreset) {
        console.error("Cloudinary env vars not set");
        resolve(null);
        return;
      }

      const body = new FormData();
      body.append("file", file);
      body.append("upload_preset", uploadPreset);
      body.append("folder", "product-images");

      const xhr = new XMLHttpRequest();
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
      };
      xhr.onload = () => {
        if (xhr.status === 200) {
          const data = JSON.parse(xhr.responseText);
          const url = data.secure_url as string | undefined;
          resolve(url ? optimizeCloudinaryUrl(url) : null);
        } else {
          console.error("Cloudinary upload failed", xhr.responseText);
          resolve(null);
        }
      };
      xhr.onerror = () => { console.error("Cloudinary upload error"); resolve(null); };
      xhr.open("POST", `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`);
      xhr.send(body);
    });
  }

  async function handleMainImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setMainImgError(null);
    setMainProgress(0);
    setUploadingMain(true);
    const url = await uploadFile(file, (pct) => setMainProgress(pct));
    if (url) {
      set("image", url);
    } else {
      setMainImgError("Upload failed. Check your connection and try again.");
    }
    setUploadingMain(false);
    setMainProgress(0);
  }

  async function handleMoreImages(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    setMoreImgError(null);
    setMoreProgress(0);
    setUploadingMore(true);
    const progresses = new Array(files.length).fill(0);
    const urls = await Promise.all(
      files.map((file, i) =>
        uploadFile(file, (pct) => {
          progresses[i] = pct;
          const avg = Math.round(progresses.reduce((a, b) => a + b, 0) / files.length);
          setMoreProgress(avg);
        })
      )
    );
    const valid = urls.filter(Boolean) as string[];
    if (valid.length < files.length) {
      setMoreImgError(`${files.length - valid.length} image(s) failed to upload, try again.`);
    }
    if (valid.length > 0) set("images", [...form.images, ...valid]);
    setUploadingMore(false);
    setMoreProgress(0);
  }

  function removeImage(idx: number) {
    set("images", form.images.filter((_, i) => i !== idx));
  }

  /* ── Submit ── */
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.name.trim())  { setError("Product name is required."); return; }
    if (!form.price.trim()) { setError("Price is required."); return; }
    if (!form.image.trim()) { setError("Upload at least one image."); return; }

    setSaving(true);
    const hasVariants = form.colors.length > 0 || form.sizes.length > 0;
    const computedStock = hasVariants
      ? Object.values(form.variant_stock).reduce((s, v) => s + v, 0)
      : form.in_stock ? (parseInt(form.stock_quantity) || 1) : 0;

    // Gallery the shop will show (same fallback as the images field below).
    const galleryImages = form.images.length ? form.images : [form.image];
    // Drop photo links for removed options or deleted photos.
    const variantImage = Object.fromEntries(
      Object.entries(form.variant_image).filter(
        ([size, url]) => form.sizes.includes(size) && galleryImages.includes(url),
      ),
    );

    const basePayload = {
      name:           form.name.trim(),
      price:          parseFloat(form.price),
      original_price: form.original_price ? parseFloat(form.original_price) : null,
      category:       form.category,
      description:    form.description.trim(),
      details:        form.details.split("\n").map((s) => s.trim()).filter(Boolean),
      tags:           form.tags.split(",").map((s) => s.trim()).filter(Boolean),
      image:          form.image,
      images:         form.images.length ? form.images : [form.image],
    };

    const payload = form.productType === "custom"
      ? {
          ...basePayload,
          stock_quantity: 0,
          in_stock: true,
          colors: [],
          sizes: [],
          variant_stock: {},
          variant_price: {},
          display_order: parseInt(form.display_order) || 0,
        }
      : {
          ...basePayload,
          stock_quantity: computedStock,
          colors:         form.colors,
          sizes:          form.sizes,
          variant_stock:  form.variant_stock,
          variant_price:  form.variant_price,
          variant_image:  variantImage,
          featured:       form.featured,
          show_on_homepage: form.show_on_homepage,
          is_handmade:    form.is_handmade,
          shipping_weight_grams: form.shipping_weight_grams.trim() ? parseInt(form.shipping_weight_grams) : null,
        };

    const endpoint = form.productType === "custom" ? "custom-products" : "products";
    const url    = isEdit ? `/api/admin/${endpoint}/${product!.id}` : `/api/admin/${endpoint}`;
    const method = isEdit ? "PATCH" : "POST";
    const res    = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();

    if (!res.ok) {
      setError(json.error ?? "Something went wrong.");
      setSaving(false);
      return;
    }

    // Point the source Featured Piece at the product just created, so the two
    // share one stock counter instead of drifting apart (migration 013). This
    // is what makes the flow a link rather than a duplicate.
    //
    // Custom products are excluded deliberately: they live in their own table,
    // and featured_pieces.product_id is a foreign key into `products`, so
    // linking one would be rejected by the database.
    if (fromFeaturedPieceId && endpoint === "products" && json.id) {
      await fetch(`/api/admin/featured-pieces/${fromFeaturedPieceId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ product_id: json.id, added_to_collections: true }),
      });
    }

    router.push("/admin/products");
    router.refresh();
  }

  /* ── UI ── */
  const inputCls = "w-full px-3 py-2 rounded-lg border border-gray-200 text-sm text-gray-900 bg-white focus:outline-none focus:border-red-300 focus:ring-2 focus:ring-red-100 transition-all";
  const labelCls = "block text-xs font-medium text-gray-600 mb-1.5 uppercase tracking-wide";

  function InventorySection({
    form,
    set,
  }: {
    form: FormState;
    set: (k: keyof FormState, v: string | boolean | string[] | Record<string, number> | Record<string, string>) => void;
  }) {
    const [colorInput, setColorInput] = useState("");
    const [sizeInput,  setSizeInput]  = useState("");

    const COMMON_SIZES = ["XS", "S", "M", "L", "XL", "XXL"];

    function addColor(val: string) {
      const v = val.trim();
      if (!v || form.colors.includes(v)) return;
      set("colors", [...form.colors, v]);
      setColorInput("");
    }

    function removeColor(c: string) {
      const next = form.colors.filter((x) => x !== c);
      set("colors", next);
      // clean up variant_stock entries for removed color
      const vs = { ...form.variant_stock };
      Object.keys(vs).forEach((k) => {
        if (k === c || k.startsWith(`${c}|`)) delete vs[k];
      });
      set("variant_stock", vs);
    }

    function addSize(val: string) {
      const v = val.trim();
      if (!v || form.sizes.includes(v)) return;
      set("sizes", [...form.sizes, v]);
      setSizeInput("");
    }

    function removeSize(s: string) {
      const next = form.sizes.filter((x) => x !== s);
      set("sizes", next);
      const vs = { ...form.variant_stock };
      Object.keys(vs).forEach((k) => {
        if (k === s || k.endsWith(`|${s}`)) delete vs[k];
      });
      set("variant_stock", vs);
      const vp = { ...form.variant_price };
      delete vp[s];
      set("variant_price", vp);
      const vi = { ...form.variant_image };
      delete vi[s];
      set("variant_image", vi);
    }

    function setStock(color: string, size: string, qty: number) {
      set("variant_stock", {
        ...form.variant_stock,
        [variantKey(color, size)]: Math.max(0, qty),
      });
    }

    function getStock(color: string, size: string): number {
      return form.variant_stock[variantKey(color, size)] ?? 0;
    }

    function setSizePrice(size: string, price: number) {
      set("variant_price", {
        ...form.variant_price,
        [size]: Math.max(0, price),
      });
    }

    function getSizePrice(size: string): string {
      const v = form.variant_price[size];
      return v !== undefined ? v.toString() : "";
    }

    const hasColors = form.colors.length > 0;
    const hasSizes  = form.sizes.length > 0;

    return (
      <div className="border border-gray-200 rounded-xl p-4 space-y-4 bg-gray-50">
        <p className="text-xs font-semibold text-gray-700 uppercase tracking-wide">Inventory</p>

        {/* Colors */}
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1.5 uppercase tracking-wide">
            Colors <span className="normal-case text-gray-400 font-normal">(optional)</span>
          </label>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {form.colors.map((c) => (
              <span key={c} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-white border border-gray-300 text-gray-700">
                {c}
                <button type="button" onClick={() => removeColor(c)} className="text-gray-400 hover:text-red-500 leading-none">×</button>
              </span>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={colorInput}
              onChange={(e) => setColorInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addColor(colorInput); } }}
              placeholder="e.g. Red, Navy Blue, Cream…"
              className="flex-1 px-3 py-1.5 rounded-lg border border-gray-200 text-sm bg-white focus:outline-none focus:border-red-300"
            />
            <button type="button" onClick={() => addColor(colorInput)}
              className="px-3 py-1.5 text-xs font-semibold bg-gray-800 text-white rounded-lg hover:bg-gray-700">
              Add
            </button>
          </div>
        </div>

        {/* Sizes */}
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1.5 uppercase tracking-wide">
            Sizes <span className="normal-case text-gray-400 font-normal">(optional)</span>
          </label>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {COMMON_SIZES.map((s) => (
              <button key={s} type="button"
                onClick={() => form.sizes.includes(s) ? removeSize(s) : addSize(s)}
                className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-colors
                  ${form.sizes.includes(s)
                    ? "bg-gray-800 text-white border-gray-800"
                    : "bg-white text-gray-600 border-gray-300 hover:border-gray-500"}`}>
                {s}
              </button>
            ))}
          </div>
          {form.sizes.filter((s) => !COMMON_SIZES.includes(s)).map((s) => (
            <span key={s} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-white border border-gray-300 text-gray-700 mr-1.5 mb-1.5">
              {s}
              <button type="button" onClick={() => removeSize(s)} className="text-gray-400 hover:text-red-500 leading-none">×</button>
            </span>
          ))}
          <div className="flex gap-2 mt-1">
            <input
              type="text"
              value={sizeInput}
              onChange={(e) => setSizeInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addSize(sizeInput); } }}
              placeholder="Custom size e.g. 2XL, 140cm…"
              className="flex-1 px-3 py-1.5 rounded-lg border border-gray-200 text-sm bg-white focus:outline-none focus:border-red-300"
            />
            <button type="button" onClick={() => addSize(sizeInput)}
              className="px-3 py-1.5 text-xs font-semibold bg-gray-800 text-white rounded-lg hover:bg-gray-700">
              Add
            </button>
          </div>
        </div>

        {/* Stock grid */}
        {(hasColors || hasSizes) ? (
          <div>
            <p className="text-xs font-medium text-gray-600 uppercase tracking-wide mb-2">Stock per variant</p>
            <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
              <table className="text-xs w-full">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200">
                    {hasColors && hasSizes && <th className="px-3 py-2 text-left font-medium text-gray-500">Color \ Size</th>}
                    {hasColors && !hasSizes && <th className="px-3 py-2 text-left font-medium text-gray-500">Color</th>}
                    {!hasColors && hasSizes && <th className="px-3 py-2 text-left font-medium text-gray-500">Size</th>}
                    {hasSizes && form.sizes.map((s) => (
                      <th key={s} className="px-3 py-2 text-center font-medium text-gray-500">{s}</th>
                    ))}
                    {!hasSizes && <th className="px-3 py-2 text-center font-medium text-gray-500">Qty</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {hasColors ? (
                    form.colors.map((color) => (
                      <tr key={color}>
                        <td className="px-3 py-2 font-medium text-gray-700">{color}</td>
                        {hasSizes ? (
                          form.sizes.map((size) => (
                            <td key={size} className="px-2 py-1.5 text-center">
                              <input
                                type="number" min={0}
                                value={getStock(color, size)}
                                onChange={(e) => setStock(color, size, parseInt(e.target.value) || 0)}
                                className="w-14 text-center px-1.5 py-1 border border-gray-200 rounded text-xs focus:outline-none focus:border-red-300"
                              />
                            </td>
                          ))
                        ) : (
                          <td className="px-2 py-1.5 text-center">
                            <input
                              type="number" min={0}
                              value={getStock(color, "")}
                              onChange={(e) => setStock(color, "", parseInt(e.target.value) || 0)}
                              className="w-14 text-center px-1.5 py-1 border border-gray-200 rounded text-xs focus:outline-none focus:border-red-300"
                            />
                          </td>
                        )}
                      </tr>
                    ))
                  ) : (
                    form.sizes.map((size) => (
                      <tr key={size}>
                        <td className="px-3 py-2 font-medium text-gray-700">{size}</td>
                        <td className="px-2 py-1.5 text-center">
                          <input
                            type="number" min={0}
                            value={getStock("", size)}
                            onChange={(e) => setStock("", size, parseInt(e.target.value) || 0)}
                            className="w-14 text-center px-1.5 py-1 border border-gray-200 rounded text-xs focus:outline-none focus:border-red-300"
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-gray-400 mt-1.5">
              Total stock: {Object.values(form.variant_stock).reduce((s, v) => s + v, 0)} units
            </p>

            {/* Per-size pricing */}
            {hasSizes && (
              <div className="mt-4">
                <p className="text-xs font-medium text-gray-600 uppercase tracking-wide mb-2">
                  Price per size <span className="normal-case text-gray-400 font-normal">(leave blank to use the base price)</span>
                </p>
                <div className="rounded-lg border border-gray-200 bg-white overflow-hidden">
                  {form.sizes.map((size, i) => (
                    <div key={size} className={`flex items-center gap-3 px-3 py-2 ${i > 0 ? "border-t border-gray-100" : ""}`}>
                      <span className="text-xs font-semibold text-gray-700 w-12">{size}</span>
                      <div className="relative flex-1 max-w-[140px]">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 text-xs">€</span>
                        <input
                          type="number"
                          min={0}
                          value={getSizePrice(size)}
                          onChange={(e) => {
                            const v = e.target.value;
                            if (v === "") {
                              const vp = { ...form.variant_price };
                              delete vp[size];
                              set("variant_price", vp);
                            } else {
                              setSizePrice(size, parseFloat(v) || 0);
                            }
                          }}
                          placeholder={form.price || "Base price"}
                          className="w-full pl-7 pr-2 py-1.5 border border-gray-200 rounded text-xs focus:outline-none focus:border-red-300"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Per-size photo: the product page gallery slides to it when the
                customer picks that size/option. Display only. */}
            {hasSizes && (
              <div className="mt-4">
                <p className="text-xs font-medium text-gray-600 uppercase tracking-wide mb-2">
                  Photo per size <span className="normal-case text-gray-400 font-normal">(optional: the shop shows this photo when the option is picked)</span>
                </p>
                {form.images.length === 0 ? (
                  <p className="text-xs text-gray-500">Add photos under &quot;Additional Images&quot; first, then pick one here.</p>
                ) : (
                  <div className="rounded-lg border border-gray-200 bg-white overflow-hidden">
                    {form.sizes.map((size, i) => {
                      const chosen = form.variant_image[size];
                      const pick = (url: string | null) => {
                        const vi = { ...form.variant_image };
                        if (url) vi[size] = url; else delete vi[size];
                        set("variant_image", vi);
                      };
                      return (
                        <div key={size} className={`flex flex-wrap items-center gap-2 px-3 py-2 ${i > 0 ? "border-t border-gray-100" : ""}`}>
                          <span className="text-xs font-semibold text-gray-700 w-24 break-words">{size}</span>
                          <button
                            type="button"
                            onClick={() => pick(null)}
                            aria-pressed={!chosen}
                            className={`h-11 px-2 rounded border text-xs ${!chosen ? "border-gray-800 bg-gray-800 text-white" : "border-gray-200 text-gray-500 hover:border-gray-400"}`}
                          >
                            None
                          </button>
                          {form.images.map((url, n) => (
                            <button
                              key={url}
                              type="button"
                              onClick={() => pick(url)}
                              aria-pressed={chosen === url}
                              aria-label={`Use photo ${n + 1} for ${size}`}
                              className={`relative h-11 w-11 overflow-hidden rounded border-2 ${chosen === url ? "border-red-700" : "border-transparent hover:border-gray-300"}`}
                            >
                              <Image src={url} alt="" fill sizes="44px" className="object-cover" />
                            </button>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          /* Simple stock field — no variants defined */
          <div className="flex items-end gap-5">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1.5 uppercase tracking-wide">Total Stock</label>
              <input
                type="number"
                value={form.stock_quantity}
                onChange={(e) => set("stock_quantity", e.target.value)}
                className="w-32 px-3 py-2 rounded-lg border border-gray-200 text-sm text-gray-900 bg-white focus:outline-none focus:border-red-300 focus:ring-2 focus:ring-red-100"
                min={0}
                placeholder="0"
              />
            </div>
            <label className="flex items-center gap-2.5 cursor-pointer select-none pb-2">
              <input
                type="checkbox"
                checked={form.in_stock}
                onChange={(e) => set("in_stock", e.target.checked)}
                className="w-4 h-4 rounded accent-red-700"
              />
              <span className="text-sm text-gray-700 font-medium">Available for purchase</span>
            </label>
          </div>
        )}
      </div>
    );
  }

  // A featured piece has no stock of its own to copy across (migration 013 —
  // it inherits its linked product's), so the prefill carries a single total
  // read from that product, with no per-color/size breakdown. If the source
  // item had colors/sizes, this form switches to per-variant stock (see
  // computedStock above) and that grid starts every cell at 0. Silently
  // defaulting it to, say, an even split would be presenting a guess as real
  // inventory, so instead this surfaces the gap and makes the admin fill in
  // real numbers.
  const prefillStockGap = !!prefill && (prefill.colors?.length || prefill.sizes?.length)
    ? Number(prefill.stock_quantity ?? 0)
    : 0;

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {error && (
        <div className="px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
          {error}
        </div>
      )}

      {prefillStockGap > 0 && (
        <div className="px-4 py-3 bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-lg">
          This item had <strong>{prefillStockGap} unit{prefillStockGap === 1 ? "" : "s"}</strong> total in Featured Pieces,
          but Featured Pieces doesn&apos;t track stock per colour/size. The stock grid below starts at 0 for every
          variant, so enter the real per-variant counts (they should add up to {prefillStockGap}, or to whatever
          you actually have on hand) before creating, otherwise this product will show as out of stock.
        </div>
      )}

      {/* Product Type Toggle */}
      <div className="flex items-center gap-3 p-4 rounded-lg bg-gray-50 border border-gray-200">
        <p className="text-sm font-medium text-gray-700">Product Type:</p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => set("productType", "regular")}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              form.productType === "regular"
                ? "bg-gray-800 text-white"
                : "bg-white text-gray-700 border border-gray-200 hover:border-gray-300"
            }`}
          >
            New Product (Stock)
          </button>
          <button
            type="button"
            onClick={() => set("productType", "custom")}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              form.productType === "custom"
                ? "text-white"
                : "bg-white text-gray-700 border border-gray-200 hover:border-gray-300"
            }`}
            style={{
              backgroundColor: form.productType === "custom" ? "#8B2035" : "white"
            }}
          >
            Custom Product (Beloved Piece)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* ── Left: main fields ── */}
        <div className="lg:col-span-2 space-y-5">

          {/* Name */}
          <div>
            <label className={labelCls}>Product Name *</label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
              className={inputCls}
              placeholder="e.g. Chunky Cable Knit Blanket"
            />
          </div>

          {/* Price row */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Price (€) *</label>
              <input
                type="number"
                value={form.price}
                onChange={(e) => set("price", e.target.value)}
                className={inputCls}
                placeholder="150000"
                min={0}
              />
            </div>
            <div>
              <label className={labelCls}>Original Price (€) for sale</label>
              <input
                type="number"
                value={form.original_price}
                onChange={(e) => set("original_price", e.target.value)}
                className={inputCls}
                placeholder="Leave blank if not on sale"
                min={0}
              />
            </div>
          </div>
          {/* The shop prices a product with sizes/options by the selected
              option's own price (ProductDetail, ProductCard, checkout
              repricing), so a change to this field alone can look ignored. */}
          {form.productType !== "custom" && form.sizes.length > 0 && (
            <p className="-mt-2 text-xs text-amber-700">
              This product has sizes/options. The shop shows and charges each option&apos;s own
              price from &quot;Price per size&quot; below. Options with a blank price use this price.
              The shop opens on the first option.
            </p>
          )}

          {/* Shipping weight — Regular Products Only (drives weight-based
              shipping cost at checkout; see lib/checkout/shipping.ts) */}
          {form.productType === "regular" && (
            <div>
              <label className={labelCls}>Shipping weight (grams)</label>
              <input
                type="number"
                value={form.shipping_weight_grams}
                onChange={(e) => set("shipping_weight_grams", e.target.value)}
                className={inputCls}
                placeholder="e.g. 1200"
                min={0}
              />
              <p className="text-xs text-gray-400 mt-1">
                Billable weight in grams. Blankets are bulky and light, so carriers usually charge on
                volumetric weight rather than actual weight. Enter whatever weight your carrier actually
                bills for this item, not what the scales say.
              </p>
            </div>
          )}

          {/* Category */}
          <div>
            <label className={labelCls}>Category *</label>
            <select
              value={form.category}
              onChange={(e) => set("category", e.target.value)}
              className={inputCls}
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          {/* Display Order — Custom Products Only */}
          {form.productType === "custom" && (
            <div>
              <label className={labelCls}>Display Order in Showcase</label>
              <input
                type="number"
                value={form.display_order}
                onChange={(e) => set("display_order", e.target.value)}
                className={inputCls}
                placeholder="0"
                min={0}
              />
              <p className="text-xs text-gray-400 mt-1">Lower number = appears first in carousel</p>
            </div>
          )}

          {/* ── Inventory — Regular Products Only ── */}
          {form.productType === "regular" && <InventorySection form={form} set={set} />}

          {/* Description */}
          <div>
            <label className={labelCls}>Description</label>
            <textarea
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
              rows={4}
              className={inputCls}
              placeholder="Describe the product: materials, dimensions, care instructions…"
            />
          </div>

          {/* Details — one per line */}
          <div>
            <label className={labelCls}>Details (one bullet per line)</label>
            <textarea
              value={form.details}
              onChange={(e) => set("details", e.target.value)}
              rows={4}
              className={inputCls}
              placeholder={"100% merino wool\nHand wash cold\nQueen size: 200cm × 200cm"}
            />
          </div>

          {/* Tags */}
          <div>
            <label className={labelCls}>Tags (comma separated)</label>
            <input
              type="text"
              value={form.tags}
              onChange={(e) => set("tags", e.target.value)}
              className={inputCls}
              placeholder="wool, blanket, merino, gift"
            />
          </div>

          {/* Toggles — Regular Products Only */}
          {form.productType === "regular" && (
            <div className="space-y-3.5">
              {/* No "Show on homepage" box here any more (owner's decision,
                  2026-12-04): the homepage "Featured pieces" section only shows
                  Featured Pieces, and which products headline the homepage is
                  picked in Admin → Homepage hero. The show_on_homepage value is
                  still sent unchanged on save, so nothing in the database moves.
                  `featured` below only sorts the /products listing. */}
              <p className="text-xs text-gray-500">
                To put this product at the top of the homepage, add it in{" "}
                <a href="/admin/hero" className="underline hover:text-gray-700">Admin → Homepage hero</a>.
              </p>
              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={form.featured}
                  onChange={(e) => set("featured", e.target.checked)}
                  className="w-4 h-4 mt-0.5 rounded accent-red-700"
                />
                <span>
                  <span className="text-sm text-gray-700 font-medium">Featured in shop listing</span>
                  <span className="block text-xs text-gray-400 mt-0.5">
                    Sorts this product to the top of the /products page. Does not affect
                    the homepage.
                  </span>
                </span>
              </label>
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={form.is_handmade}
                  onChange={(e) => set("is_handmade", e.target.checked)}
                  className="w-4 h-4 rounded accent-red-700"
                />
                <span className="text-sm text-gray-700 font-medium">Handmade</span>
              </label>
            </div>
          )}
        </div>

        {/* ── Right: images ── */}
        <div className="space-y-5">

          {/* Main image */}
          <div>
            <label className={labelCls}>Main Image *</label>
            <div className="relative group/main">
              <div
                onClick={() => !uploadingMain && !form.image && fileRef.current?.click()}
                className={`relative aspect-square rounded-xl border-2 border-dashed border-gray-200 bg-gray-50 overflow-hidden flex items-center justify-center transition-colors ${!form.image ? "cursor-pointer hover:border-gray-300 hover:bg-gray-100" : ""}`}
              >
                {form.image ? (
                  <Image src={form.image} alt="Main" fill sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw" priority className="object-cover" />
                ) : (
                  <div className="text-center p-4">
                    <svg className="w-8 h-8 text-gray-300 mx-auto mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
                    </svg>
                    <p className="text-xs text-gray-400">{uploadingMain ? "Uploading…" : "Click to upload"}</p>
                  </div>
                )}
                {/* Remove + Change are ALWAYS visible: touch screens (phone,
                    tablet) have no hover, so hover-only controls were
                    unreachable there. Both are 44px touch targets. */}
                {form.image && !uploadingMain && (
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); set("image", ""); if (fileRef.current) fileRef.current.value = ""; }}
                    className="absolute top-2 right-2 flex h-11 items-center gap-1.5 rounded-full pl-3 pr-4 text-sm font-semibold text-white shadow-md
                               focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-burgundy"
                    style={{ backgroundColor: "#8B2035", touchAction: "manipulation" }}
                    aria-label="Remove main image"
                  >
                    <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                    Remove
                  </button>
                )}
                {form.image && !uploadingMain && (
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); fileRef.current?.click(); }}
                    className="absolute bottom-2 left-1/2 -translate-x-1/2 flex h-11 items-center gap-1.5 px-4 rounded-full text-sm font-semibold text-white shadow-md whitespace-nowrap
                               focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    style={{ backgroundColor: "rgba(26,8,16,0.8)", touchAction: "manipulation" }}
                    aria-label="Change main image"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
                    </svg>
                    Change
                  </button>
                )}
              {uploadingMain && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2"
                     style={{ backgroundColor: "rgba(26,8,16,0.62)", backdropFilter: "blur(2px)" }}>
                  <span
                    className="text-white tabular-nums"
                    style={{ fontFamily: "var(--font-heading)", fontSize: "1.1rem", fontWeight: 600, lineHeight: 1, letterSpacing: "0.01em" }}
                  >
                    {mainProgress}%
                  </span>
                  <div className="w-2/3 h-1 rounded-full overflow-hidden" style={{ backgroundColor: "rgba(255,255,255,0.2)" }}>
                    <div
                      className="h-full rounded-full transition-all duration-150"
                      style={{ width: `${mainProgress}%`, backgroundColor: "#8B2035" }}
                    />
                  </div>
                  <span className="text-white/60 text-xs tracking-widest uppercase">uploading</span>
                </div>
              )}
              </div>
            </div>
            {/* Error message */}
            {mainImgError && (
              <div className="mt-2 flex items-center gap-2 text-xs text-red-600">
                <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
                </svg>
                <span>{mainImgError}</span>
                <button type="button" onClick={() => { setMainImgError(null); fileRef.current?.click(); }} className="underline font-medium hover:text-red-700">Try again</button>
              </div>
            )}
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleMainImage} />
            {form.image && (
              <input
                type="text"
                value={form.image}
                onChange={(e) => set("image", e.target.value)}
                className={`${inputCls} mt-2 text-xs`}
                placeholder="or paste image URL"
              />
            )}
            {!form.image && (
              <input
                type="text"
                onChange={(e) => set("image", e.target.value)}
                className={`${inputCls} mt-2 text-xs`}
                placeholder="or paste image URL directly"
              />
            )}
          </div>

          {/* Additional images */}
          <div>
            <label className={labelCls}>Additional Images</label>
            {/* Progress bar for additional images */}
            {uploadingMore && (
              <div className="mb-3 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-gray-500 tracking-wide uppercase">Uploading…</span>
                  <span className="text-xs font-bold tabular-nums" style={{ color: "#8B2035" }}>{moreProgress}%</span>
                </div>
                <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: "#F5EDE0" }}>
                  <div
                    className="h-full rounded-full transition-all duration-200"
                    style={{ width: `${moreProgress}%`, backgroundColor: "#8B2035" }}
                  />
                </div>
              </div>
            )}
            <div className="grid grid-cols-3 gap-2 mb-2">
              {form.images.map((img, i) => (
                <div key={i} className="relative aspect-square rounded-lg overflow-hidden bg-gray-100">
                  <Image src={img} alt={`Additional image ${i + 1}`} fill sizes="(max-width: 768px) 33vw, 150px" className="object-cover" />
                  {/* Always visible (no hover on touch screens). The 44px
                      button is a transparent hit area around a 32px circle. */}
                  <button
                    type="button"
                    onClick={() => removeImage(i)}
                    aria-label={`Remove additional image ${i + 1}`}
                    style={{ touchAction: "manipulation" }}
                    className="group/rm absolute top-0 right-0 flex h-11 w-11 items-center justify-center focus:outline-none"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-full text-white shadow-md
                                     group-active/rm:scale-90 group-focus-visible/rm:ring-2 group-focus-visible/rm:ring-white transition-transform"
                          style={{ backgroundColor: "#8B2035" }}>
                      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </span>
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() => !uploadingMore && moreRef.current?.click()}
                aria-label="Add more images"
                className="aspect-square rounded-lg border-2 border-dashed border-gray-200 bg-gray-50 hover:border-gray-300 text-gray-300 hover:text-gray-400 text-2xl flex items-center justify-center transition-colors disabled:opacity-50"
              >{uploadingMore ? "…" : "+"}</button>
            </div>
            {/* Error message */}
            {moreImgError && (
              <div className="flex items-center gap-2 text-xs text-red-600 mt-1">
                <svg className="w-3.5 h-3.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
                </svg>
                <span>{moreImgError}</span>
                <button type="button" onClick={() => { setMoreImgError(null); moreRef.current?.click(); }} className="underline font-medium hover:text-red-700">Try again</button>
              </div>
            )}
            <input ref={moreRef} type="file" accept="image/*" multiple className="hidden" onChange={handleMoreImages} />
          </div>
        </div>
      </div>

      {/* Submit */}
      <div className="flex items-center gap-3 pt-2">
        <button
          type="submit"
          disabled={saving || uploadingMain || uploadingMore}
          className="px-6 py-2.5 rounded-lg text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
          style={{ backgroundColor: "#8B2035" }}
        >
          {saving ? "Saving…" : isEdit ? "Save Changes" : form.productType === "custom" ? "Create Beloved Piece" : "Create Product"}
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
