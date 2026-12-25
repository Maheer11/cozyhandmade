import type { Metadata } from "next";

// Keeps the signed-in account pages (/account, /account/orders) out of search
// results: <meta name="robots" content="noindex, follow">. Renders nothing of its own.
export const metadata: Metadata = {
  robots: { index: false, follow: true },
};

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return children;
}
