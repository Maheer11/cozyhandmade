import type { Metadata } from "next";

// Keeps the password reset page out of search results:
// <meta name="robots" content="noindex, follow">. A server component because
// the page itself is a client component, which can't export metadata.
export const metadata: Metadata = {
  robots: { index: false, follow: true },
};

export default function ResetPasswordLayout({ children }: { children: React.ReactNode }) {
  return children;
}
