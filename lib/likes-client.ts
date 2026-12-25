"use client";

// Likes in the browser: which items this device liked (localStorage), the
// device's random id (not personal data), and a toggle that saves through
// POST /api/likes. Same storage keys and behaviour as the earlier phone hero
// carousel (components/home/HeroMobileCarousel), so existing likes carry over.

import { useMemo, useState, useSyncExternalStore } from "react";
import { likeKey, type LikeSource } from "@/lib/likes";

const LIKED_KEY = "cozi_liked";
const DEVICE_KEY = "cozi_device_id";
const LIKED_EVENT = "cozi-liked-change";
const EMPTY = "[]";

function readLikedRaw(): string {
  try {
    return localStorage.getItem(LIKED_KEY) ?? EMPTY;
  } catch {
    return EMPTY;
  }
}

function writeLiked(key: string, on: boolean) {
  try {
    const set = new Set<string>(JSON.parse(readLikedRaw()));
    if (on) set.add(key);
    else set.delete(key);
    localStorage.setItem(LIKED_KEY, JSON.stringify([...set]));
  } catch {
    /* storage blocked: the heart still works for this visit via the server count */
  }
  window.dispatchEvent(new Event(LIKED_EVENT));
}

function subscribeLiked(onChange: () => void) {
  window.addEventListener(LIKED_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(LIKED_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function deviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_KEY);
    if (existing) return existing;
    const id = crypto.randomUUID();
    localStorage.setItem(DEVICE_KEY, id);
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

/** Like counts and this device's likes, with an optimistic toggle. */
export function useLikes(initialCounts: Record<string, number>) {
  const [counts, setCounts] = useState<Record<string, number>>(initialCounts);
  const raw = useSyncExternalStore(subscribeLiked, readLikedRaw, () => EMPTY);
  const liked = useMemo(() => {
    try {
      const arr = JSON.parse(raw);
      return new Set<string>(Array.isArray(arr) ? arr : []);
    } catch {
      return new Set<string>();
    }
  }, [raw]);

  const toggle = async (source: LikeSource, id: string) => {
    const key = likeKey(source, id);
    const nowLiked = !liked.has(key);
    writeLiked(key, nowLiked);
    setCounts((c) => ({ ...c, [key]: Math.max(0, (c[key] ?? 0) + (nowLiked ? 1 : -1)) }));
    try {
      const res = await fetch("/api/likes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source, id, deviceId: deviceId(), liked: nowLiked }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { count: number };
      setCounts((c) => ({ ...c, [key]: data.count }));
    } catch {
      writeLiked(key, !nowLiked);
      setCounts((c) => ({ ...c, [key]: Math.max(0, (c[key] ?? 0) + (nowLiked ? -1 : 1)) }));
    }
  };

  return {
    count: (source: LikeSource, id: string) => counts[likeKey(source, id)] ?? 0,
    isLiked: (source: LikeSource, id: string) => liked.has(likeKey(source, id)),
    toggle,
  };
}
