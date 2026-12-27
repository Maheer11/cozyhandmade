import type { Metadata } from "next";

// Keeps the sign-in pages (/auth/login, /auth/signup, /auth/forgot,
// /auth/confirm) out of search results: <meta name="robots" content="noindex, follow">.
// A server component on purpose: the pages themselves are client components,
// which can't export metadata. It renders nothing of its own.
export const metadata: Metadata = {
  robots: { index: false, follow: true },
};

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return children;
}
