import type { Metadata } from "next";
import CustomOrderTag from "@/components/home/CustomOrderTag";
import { getCustomPieces } from "@/lib/custom-pieces";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Custom order | Cozi Handmade",
  description: "Describe the piece you'd like, your way. Handmade for you in Ireland.",
};

// The homepage's "Have it made for you" tag with the form already open, and
// nothing else (owner's decision, 2026-12-27: no photos, one custom order flow
// everywhere). ?piece=<slug> comes from the old piece links
// (/custom-order/<slug>) and fills in the piece's name.
export default async function CustomOrderPage({ searchParams }: PageProps<"/custom-order">) {
  const { piece } = await searchParams;
  const pieces = typeof piece === "string" ? await getCustomPieces(await createClient()) : [];
  return (
    <div className="mx-auto w-full 3xl:max-w-[96rem] 4xl:max-w-[118rem]">
      <CustomOrderTag startOpen startPiece={pieces.find((p) => p.slug === piece)?.name} />
    </div>
  );
}
