"use client";

// Picks and orders the homepage hero's products. Nothing changes on the site
// until "Save": the server replaces the whole selection in one step.

import Image from "next/image";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { HERO_MAX } from "@/lib/hero";

export interface HeroProductOption {
  id: string;
  name: string;
  image: string | null;
  stock_quantity: number;
  hero_position: number | null;
}

const BTN =
  "px-3 py-1.5 text-xs font-medium rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed";
const PRIMARY =
  "px-5 py-2.5 rounded-lg text-sm font-medium text-white bg-burgundy transition-opacity hover:opacity-90 disabled:opacity-50";

export default function HeroManager({ products }: { products: HeroProductOption[] }) {
  const router = useRouter();
  const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const savedIds = useMemo(
    () =>
      products
        .filter((p) => p.hero_position !== null)
        .sort((a, b) => (a.hero_position as number) - (b.hero_position as number))
        .map((p) => p.id),
    [products],
  );

  const [ids, setIds] = useState<string[]>(savedIds);
  const [adding, setAdding] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const dirty = ids.join(",") !== savedIds.join(",");
  const full = ids.length >= HERO_MAX;
  const available = products.filter((p) => !ids.includes(p.id));
  const pickedInStock = ids.filter((id) => (byId.get(id)?.stock_quantity ?? 0) > 0).length;

  function move(index: number, dir: -1 | 1) {
    const next = [...ids];
    const target = index + dir;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setIds(next);
    setNotice(null);
  }

  function remove(id: string) {
    setIds(ids.filter((x) => x !== id));
    setNotice(null);
  }

  function add() {
    if (!adding || ids.includes(adding) || full) return;
    setIds([...ids, adding]);
    setAdding("");
    setNotice(null);
  }

  async function save() {
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/hero", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productIds: ids }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ kind: "error", text: typeof data.error === "string" ? data.error : "Couldn't save. Try again." });
        return;
      }
      setNotice({
        kind: "ok",
        text: ids.length
          ? "Saved. The homepage hero now shows your picks."
          : "Saved. No picks, so the hero shows every in-stock product again.",
      });
      router.refresh();
    } catch {
      setNotice({ kind: "error", text: "Couldn't save. Check your connection." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5 max-w-3xl">
      {/* How it works, in the owner's words. */}
      <div className="px-4 py-3 rounded-xl bg-gray-50 border border-gray-200 text-sm text-gray-600 space-y-1">
        <p>
          <strong className="text-gray-800">Sold-out products are hidden automatically</strong>, even if they are picked, and come
          back when they are restocked.
        </p>
        <p>
          With <strong className="text-gray-800">no picks</strong> (or none in stock), the hero shows every in-stock product, newest
          first.
        </p>
        <p>
          This is separate from <em>Show on homepage</em> on a product, which controls the Featured Pieces section lower down.
        </p>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm">
        <div className="flex items-center justify-between px-5 py-3 border-b border-gray-100">
          <h2 className="text-sm font-semibold text-gray-900">
            In the hero{" "}
            <span className="font-normal text-gray-500">
              ({ids.length} picked, {pickedInStock} in stock · max {HERO_MAX})
            </span>
          </h2>
        </div>

        {ids.length === 0 ? (
          <p className="px-5 py-6 text-sm text-gray-500">
            Nothing picked. The hero is showing every in-stock product.
          </p>
        ) : (
          <ol className="divide-y divide-gray-100" aria-label="Products in the hero">
            {ids.map((id, i) => {
              const p = byId.get(id);
              if (!p) return null;
              const soldOut = p.stock_quantity <= 0;
              return (
                <li key={id} className="flex items-center gap-3 px-5 py-3">
                  <span className="w-6 text-sm font-medium text-gray-400 tabular-nums">{i + 1}</span>
                  <div className="w-10 h-10 shrink-0 rounded-lg overflow-hidden bg-gray-100">
                    {p.image && (
                      <Image src={p.image} alt="" width={40} height={40} className="w-full h-full object-cover" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-gray-900 truncate">{p.name}</p>
                    {soldOut && (
                      <p className="text-xs text-amber-700">Sold out: hidden from the hero until restocked</p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      className={`${BTN} text-gray-600 bg-gray-100 hover:bg-gray-200`}
                      disabled={i === 0}
                      onClick={() => move(i, -1)}
                      aria-label={`Move ${p.name} up`}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className={`${BTN} text-gray-600 bg-gray-100 hover:bg-gray-200`}
                      disabled={i === ids.length - 1}
                      onClick={() => move(i, 1)}
                      aria-label={`Move ${p.name} down`}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className={`${BTN} text-red-600 bg-red-50 hover:bg-red-100`}
                      onClick={() => remove(id)}
                      aria-label={`Remove ${p.name} from the hero`}
                    >
                      Remove
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
        )}

        <div className="flex flex-wrap items-center gap-2 px-5 py-4 border-t border-gray-100">
          <label htmlFor="hero-add" className="sr-only">
            Product to add
          </label>
          <select
            id="hero-add"
            className="min-w-0 flex-1 px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white disabled:bg-gray-50"
            value={adding}
            disabled={full || available.length === 0}
            onChange={(e) => setAdding(e.target.value)}
          >
            <option value="">{full ? `Maximum of ${HERO_MAX} reached` : "Choose a product to add…"}</option>
            {available.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.stock_quantity <= 0 ? " (sold out)" : ""}
              </option>
            ))}
          </select>
          <button
            type="button"
            className={`${BTN} py-2 text-white bg-gray-800 hover:bg-gray-900`}
            disabled={!adding || full}
            onClick={add}
          >
            + Add to hero
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className={PRIMARY} disabled={saving || !dirty} onClick={save}>
          {saving ? "Saving…" : "Save hero"}
        </button>
        {dirty && !saving && (
          <button
            type="button"
            className="text-sm text-gray-500 hover:text-gray-700 underline"
            onClick={() => {
              setIds(savedIds);
              setNotice(null);
            }}
          >
            Undo changes
          </button>
        )}
        {notice && (
          <p role="status" className={`text-sm ${notice.kind === "ok" ? "text-green-700" : "text-red-700"}`}>
            {notice.text}
          </p>
        )}
      </div>
    </div>
  );
}
