import Link from "next/link";
import { cn } from "@/components/ui/cn";

// The two doors into the shop, under the header on the homepage: ready-made
// pieces, or a piece made to order. Phones and tablets only: boxes with an
// arrow, like the category boxes, so they read as buttons (owner, 2026-12-27).
// Desktop has both links in the menu just above.
const TABS = [
  { href: "/products", label: "Shop", look: "border-brown bg-brown text-milk active:bg-burgundy" },
  { href: "/custom-order", label: "Made for you", look: "border-brown bg-white text-brown active:bg-peach" },
];

export default function StoreTabs() {
  return (
    <nav aria-label="Shop or made for you" className="px-4 py-3 lg:hidden">
      <ul className="grid grid-cols-2 gap-2">
        {TABS.map((t) => (
          <li key={t.href} className="grid">
            <Link
              href={t.href}
              className={cn(
                "focus-ring flex min-h-12 items-center justify-between gap-2 rounded-[4px] border px-4 font-body text-[13px] font-semibold uppercase leading-[18px] tracking-[0.08em] transition-colors duration-150",
                t.look,
              )}
            >
              {t.label}
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
