import type { Metadata } from "next";
import RequestReceipt from "@/components/custom-order/RequestReceipt";

// The homepage tag's request page (components/home/CustomOrderTag →
// here): a receipt of what the customer typed, then WhatsApp. Its content
// lives in the visitor's browser only, so it's kept out of search results.
// "request" is reserved, so no custom piece can take this address
// (lib/custom-pieces.ts REQUEST_SLUG).

export const metadata: Metadata = {
  title: "Your request | Custom order | Cozi Handmade",
  robots: { index: false, follow: true },
};

export default function CustomRequestPage() {
  return (
    <div className="bg-cream">
      <div className="page-container max-w-xl pb-28 pt-6 lg:max-w-[70rem] lg:pb-20 lg:pt-12">
        <RequestReceipt />
      </div>
    </div>
  );
}
