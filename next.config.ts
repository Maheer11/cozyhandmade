import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Next's default. (60 was only used by the old phone hero carousel.)
    qualities: [75],
    remotePatterns: [
      { protocol: "https", hostname: "picsum.photos" },
      { protocol: "https", hostname: "*.supabase.co" },
      { protocol: "https", hostname: "res.cloudinary.com" },
    ],
  },
  // Custom order payment links: anyone holding one can open it, so keep them out
  // of search results, caches and the Referer header.
  async headers() {
    const headers = [
      { key: "X-Robots-Tag", value: "noindex, nofollow" },
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "Cache-Control", value: "private, no-store" },
    ];
    return [
      { source: "/pay/:path*", headers },
      { source: "/api/pay/:path*", headers },
    ];
  },
  // "New In" was renamed to "Featured Pieces" — these keep old bookmarked/
  // shared links working permanently rather than 404ing.
  async redirects() {
    return [
      { source: "/new-in", destination: "/featured-pieces", permanent: true },
      { source: "/new-in/:id", destination: "/featured-pieces/:id", permanent: true },
      { source: "/admin/new-in", destination: "/admin/featured-pieces", permanent: true },
      { source: "/admin/new-in/new", destination: "/admin/featured-pieces/new", permanent: true },
      { source: "/admin/new-in/:id/edit", destination: "/admin/featured-pieces/:id/edit", permanent: true },
    ];
  },
};

export default nextConfig;
