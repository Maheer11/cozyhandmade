import type { Metadata } from "next";
import PieceGrid from "@/components/custom-order/PieceGrid";
import { getCustomPieces } from "@/lib/custom-pieces";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "Custom order | Cozi Handmade",
  description: "Choose a piece and tell us your colours. Handmade for you in Ireland.",
};

// Pick a piece to have made, or "Something else in mind?" (chosen design,
// 2026-12-24). Each piece opens /custom-order/<slug>. The pieces are edited in
// /admin/custom-pieces.
export default async function CustomOrderPage() {
  const pieces = await getCustomPieces(await createClient());
  return (
    <div className="bg-cream">
      <div className="page-container max-w-5xl pb-16 pt-6 lg:pt-12">
        <PieceGrid pieces={pieces} headingLevel="h1" headingId="custom-order-heading" />
      </div>
    </div>
  );
}
