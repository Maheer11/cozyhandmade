import { notFound, redirect } from "next/navigation";
import { SOMETHING_ELSE_SLUG } from "@/config/custom-pieces";
import { getCustomPieces } from "@/lib/custom-pieces";
import { createClient } from "@/lib/supabase/server";

// Links to a single piece (/admin/custom-pieces) that people may have saved or
// shared. They open the custom order form with the piece's name filled in
// (owner's decision, 2026-12-27: one custom order flow everywhere). Anything
// that isn't a piece is a 404.
export default async function CustomPiecePage({ params }: PageProps<"/custom-order/[slug]">) {
  const { slug } = await params;
  if (slug === SOMETHING_ELSE_SLUG) redirect("/custom-order");
  const pieces = await getCustomPieces(await createClient());
  if (!pieces.some((p) => p.slug === slug)) notFound();
  redirect(`/custom-order?piece=${encodeURIComponent(slug)}`);
}
