import Image from "next/image";
import Link from "next/link";
import { DESKTOP_HERO_TILES, findCustomPiece } from "@/config/custom-pieces";
import { cn } from "@/components/ui/cn";
import ColoursCard from "./ColoursCard";
import { ArrowRight } from "./ui";

// Desktop homepage hero, lg and up (chosen design E, 2026-12-24): heading and
// buttons, then a mosaic of custom pieces and the "Your colours" card. Every
// tile opens that piece's custom order. A tile without a photo is a plain
// brand colour (milk text passes AA on it).

function Tile({
  slug,
  title,
  sub,
  fallback,
  big = false,
  className,
}: {
  slug: string;
  title: string;
  sub?: string;
  fallback: string;
  big?: boolean;
  className?: string;
}) {
  const piece = findCustomPiece(slug);
  const image = piece?.image ?? null;
  return (
    <Link
      href={`/custom-order/${slug}`}
      className={cn(
        "focus-ring group relative block overflow-hidden rounded-[30px] text-white",
        image ? "bg-peach" : fallback,
        className,
      )}
    >
      {image && (
        <>
          <Image
            src={image}
            alt=""
            fill
            sizes={big ? "36vw" : "28vw"}
            className="object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
          />
          {/* A dark fade under the words so white text stays readable on any photo. */}
          <span aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(180deg,rgba(45,14,4,0)_48%,rgba(45,14,4,.78)_100%)]" />
        </>
      )}
      <span
        aria-hidden="true"
        className={cn(
          "absolute grid place-items-center rounded-full bg-white text-brown",
          big ? "right-5 top-5 h-14 w-14" : "right-[18px] top-[18px] h-12 w-12",
        )}
      >
        <svg viewBox="0 0 24 24" className={big ? "h-7 w-7" : "h-6 w-6"} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M7 17L17 7M9 7h8v8" />
        </svg>
      </span>
      <span className={cn("absolute font-body font-medium", big ? "inset-x-[22px] bottom-5 text-[22px] leading-[29px]" : "inset-x-5 bottom-[18px] text-lg leading-6")}>
        {title}
        {sub && <span className="block text-sm font-normal leading-[21px]">{sub}</span>}
      </span>
    </Link>
  );
}

export default function DesktopHero() {
  const t = DESKTOP_HERO_TILES;
  return (
    <section aria-labelledby="desktop-hero-heading" className="page-container pt-6">
      <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,420px)] items-end gap-12 xl:grid-cols-[minmax(0,1fr)_480px]">
        <h1 id="desktop-hero-heading" className="font-heading text-[46px] font-semibold leading-[54px] tracking-[-0.02em] text-brown">
          <span className="text-orange">Handmade</span>{" "}
          <span className="relative inline-block h-[38px] w-[70px] overflow-hidden rounded-[13px] align-[-6px]">
            <Image src="/images/tbk3.JPG" alt="" fill sizes="70px" className="object-cover" />
          </span>
          <br />
          just for you
        </h1>
        <div className="pb-2.5">
          <p className="mb-5 font-body text-base leading-6 text-brown">
            Blankets, bags and baskets, made by hand in Ireland in the colours you choose.
          </p>
          <div className="flex gap-3">
            <Link
              href="/custom-order"
              className="focus-ring inline-flex h-[60px] items-center gap-4 rounded-pill bg-burgundy px-7 font-body text-[15px] font-medium text-white transition-colors hover:bg-burgundy-dark"
            >
              Start a custom order <ArrowRight />
            </Link>
            <Link
              href="/products"
              className="focus-ring inline-flex h-[60px] items-center rounded-pill border-[1.5px] border-brown px-8 font-body text-[15px] font-medium text-brown transition-colors hover:bg-brown hover:text-cream"
            >
              Shop
            </Link>
          </div>
        </div>
      </div>

      <div className="mt-10 grid h-[clamp(560px,53vw,768px)] grid-cols-[5fr_5fr_4fr] gap-3.5">
        <Tile slug={t.large.slug} title={t.large.title} sub={t.large.sub} fallback="bg-brown" big className="h-full" />
        <div className="flex min-h-0 flex-col gap-3.5">
          <ColoursCard />
          <Tile slug={t.middle.slug} title={t.middle.title} fallback="bg-brown" className="min-h-0 flex-1" />
        </div>
        <div className="flex min-h-0 flex-col gap-3.5">
          <Tile slug={t.rightTop.slug} title={t.rightTop.title} fallback="bg-orange" className="h-[52%] shrink-0" />
          <Tile slug={t.rightBottom.slug} title={t.rightBottom.title} fallback="bg-burgundy" className="min-h-0 flex-1" />
        </div>
      </div>
    </section>
  );
}
