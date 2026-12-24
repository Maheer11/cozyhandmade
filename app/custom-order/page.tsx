import type { Metadata } from "next";
import PieceGrid from "@/components/custom-order/PieceGrid";

export const metadata: Metadata = {
  title: "Custom order | Cozi Handmade",
  description: "Choose a piece and tell us your colours. Handmade for you in Ireland.",
};

// Pick a piece to have made, or "Something else in mind?" (chosen design,
// 2026-12-24). Each piece opens /custom-order/<slug>.
export default function CustomOrderPage() {
  return (
    <div className="bg-cream">
      <div className="page-container max-w-5xl pb-16 pt-6 lg:pt-12">
        <PieceGrid headingLevel="h1" headingId="custom-order-heading" />
      </div>
    </div>
  );
}
