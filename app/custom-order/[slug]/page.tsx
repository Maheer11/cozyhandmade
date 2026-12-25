import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense, cache } from "react";
import CustomOrderFlow, { FlowPlaceholder } from "@/components/custom-order/CustomOrderFlow";
import { SOMETHING_ELSE_SLUG } from "@/config/custom-pieces";
import { getCustomPieces } from "@/lib/custom-pieces";
import { createClient } from "@/lib/supabase/server";

// One page per piece in /admin/custom-pieces (lib/custom-pieces.ts), plus
// "something-else". Read on every visit, so a piece the owner adds or removes
// shows up (or 404s) straight away. Anything else is a 404.

// cache(): the title and the page share one read per request.
const loadPieces = cache(async () => getCustomPieces(await createClient()));

export async function generateMetadata({ params }: PageProps<"/custom-order/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const name =
    slug === SOMETHING_ELSE_SLUG
      ? "Something else"
      : (await loadPieces()).find((p) => p.slug === slug)?.name ?? "Custom order";
  return { title: `${name} | Custom order | Cozi Handmade` };
}

export default async function CustomPiecePage({ params }: PageProps<"/custom-order/[slug]">) {
  const { slug } = await params;
  const pieces = slug === SOMETHING_ELSE_SLUG ? [] : await loadPieces();
  const piece = pieces.find((p) => p.slug === slug) ?? null;
  if (slug !== SOMETHING_ELSE_SLUG && !piece) notFound();
  const sameTab = piece ? pieces.filter((p) => p.tab === piece.tab) : [];
  return (
    <div className="bg-cream">
      {/* The steps read ?step= from the URL (useSearchParams), so they render
          in the browser under this Suspense boundary. */}
      <Suspense fallback={<FlowPlaceholder />}>
        <CustomOrderFlow slug={slug} piece={piece} sameTab={sameTab} />
      </Suspense>
    </div>
  );
}
