import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import CustomOrderFlow, { FlowPlaceholder } from "@/components/custom-order/CustomOrderFlow";
import { CUSTOM_PIECES, SOMETHING_ELSE_SLUG, findCustomPiece } from "@/config/custom-pieces";

// One page per piece in config/custom-pieces.ts, plus "something-else".
// Anything else is a 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return [...CUSTOM_PIECES.map((p) => ({ slug: p.slug })), { slug: SOMETHING_ELSE_SLUG }];
}

export async function generateMetadata({ params }: PageProps<"/custom-order/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const name = slug === SOMETHING_ELSE_SLUG ? "Something else" : findCustomPiece(slug)?.name ?? "Custom order";
  return { title: `${name} | Custom order | Cozi Handmade` };
}

export default async function CustomPiecePage({ params }: PageProps<"/custom-order/[slug]">) {
  const { slug } = await params;
  if (slug !== SOMETHING_ELSE_SLUG && !findCustomPiece(slug)) notFound();
  return (
    <div className="bg-cream">
      {/* The steps read ?step= from the URL (useSearchParams), so they render
          in the browser under this Suspense boundary. */}
      <Suspense fallback={<FlowPlaceholder />}>
        <CustomOrderFlow slug={slug} />
      </Suspense>
    </div>
  );
}
