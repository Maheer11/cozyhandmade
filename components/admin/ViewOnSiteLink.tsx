// "View on site ↗": opens the public page of an admin item in a new tab, so
// the owner can check what customers see without leaving the dashboard.
// A plain <a> (not next/link): it leaves the admin, in a new tab.

export default function ViewOnSiteLink({
  href,
  label = "View on site",
  size = "sm",
}: {
  /** Public path, e.g. /products/abc or /featured-pieces/abc. */
  href: string;
  label?: string;
  /** "sm" for table rows, "md" for page headers. */
  size?: "sm" | "md";
}) {
  const sizing = size === "md" ? "px-4 py-2 text-sm" : "px-3 py-1.5 text-xs";
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex items-center gap-1 ${sizing} font-medium text-gray-600 bg-white border border-gray-200
                  hover:bg-gray-50 rounded-lg transition-colors whitespace-nowrap`}
    >
      {label}
      <span aria-hidden="true">↗</span>
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
