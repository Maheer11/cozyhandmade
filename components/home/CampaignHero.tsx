import Image from "next/image";
import { HOME_HERO_PHOTO } from "@/config/home";
import CustomOrderButton from "./CustomOrderButton";

// Top of the desktop homepage (option D, 2026-12-26): photo left (3/5),
// orange block right (2/5). Phones and tablets show the "Have it made for
// you" tag instead (CustomOrderTag; owner's decision, 2026-12-26), so this is
// hidden below lg and the photo asks for the smallest file there. Milk text
// on orange (5.46:1); the button is the milk "orange" tone, never burgundy on
// orange (docs/DESIGN.md §2).
export default function CampaignHero() {
  return (
    <section aria-labelledby="home-hero-heading" className="hidden lg:grid lg:h-[clamp(560px,44vw,760px)] lg:grid-cols-[3fr_2fr]">
      <div className="relative h-[min(113vw,560px)] bg-peach md:h-[560px] lg:h-full">
        <Image
          src={HOME_HERO_PHOTO.src}
          alt={HOME_HERO_PHOTO.alt}
          fill
          loading="eager"
          fetchPriority="high"
          sizes="(min-width: 1024px) 60vw, 1px"
          className="object-cover"
        />
      </div>
      <div className="flex flex-col justify-center bg-orange px-5 pb-8 pt-7 text-milk md:px-8 lg:px-16 lg:py-12">
        <p className="font-body text-[11px] font-semibold uppercase tracking-[0.3em] lg:text-xs">Made for you</p>
        <h1
          id="home-hero-heading"
          className="mt-2 font-heading text-[32px] font-semibold uppercase leading-9 tracking-[-0.01em] lg:mt-3.5 lg:text-[56px] lg:leading-[60px]"
        >
          Your piece,
          <br />
          your colours
        </h1>
        <p className="mt-2.5 max-w-[420px] font-body text-sm leading-[22px] lg:mt-4 lg:text-base lg:leading-[26px]">
          Throws, bags and baskets, handmade in Ireland in the colours you choose.
        </p>
        <CustomOrderButton tone="orange" className="mt-8 w-full max-w-[340px] lg:mt-10 lg:w-[300px]" />
      </div>
    </section>
  );
}
