import Link from "next/link";

// The two doors into the shop, under the header on the homepage (option D,
// 2026-12-26): ready-made pieces, or a piece made to order. Plain links;
// the homepage itself is neither, so no tab is marked current.
const TABS = [
  { href: "/products", label: "Shop" },
  { href: "/custom-order", label: "Made for you" },
];

export default function StoreTabs() {
  return (
    <nav aria-label="Shop or made for you" className="border-y border-line">
      <ul className="flex lg:px-8">
        {TABS.map((t) => (
          <li key={t.href} className="flex-1 lg:flex-none">
            <Link
              href={t.href}
              className="focus-ring flex h-12 items-center justify-center px-7 font-body text-[13px] font-semibold uppercase tracking-[0.12em] text-brown hover:shadow-[inset_0_-3px_0_var(--color-brown)]"
            >
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
