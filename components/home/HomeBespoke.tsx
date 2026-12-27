import Image from "next/image";
import { HOME_PROCESS_PHOTO } from "@/config/home";
import CustomOrderButton from "./CustomOrderButton";

// "The bespoke process" (option D, 2026-12-26). The two steps are the
// owner's wording, exactly. Desktop only (lg+): the owner took it off phones
// and tablets on 2026-12-26. The smaller-screen classes below are unused. From lg:
// photo left, text right.
const STEPS = [
  "Choose your piece, preferred colours and desired date.",
  "Your piece is thoughtfully handcrafted in Ireland.",
];

export default function HomeBespoke() {
  return (
    <section aria-labelledby="bespoke-heading" className="hidden lg:mt-20 lg:grid lg:h-[clamp(480px,37vw,640px)] lg:grid-cols-2">
      <div className="relative aspect-[4/3] bg-peach md:aspect-auto md:h-[440px] lg:h-full">
        <Image src={HOME_PROCESS_PHOTO.src} alt={HOME_PROCESS_PHOTO.alt} fill sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover" />
      </div>
      <div className="flex flex-col justify-center px-5 pt-6 md:px-8 lg:px-20 lg:pt-0">
        <h2 id="bespoke-heading" className="font-heading text-2xl font-semibold uppercase leading-[30px] text-brown lg:text-4xl lg:leading-[42px]">
          The bespoke process
        </h2>
        <ol className="mt-3 space-y-1.5 font-body text-sm leading-[22px] text-brown lg:mt-5 lg:space-y-2 lg:text-base lg:leading-[26px]">
          {STEPS.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
        <CustomOrderButton tone="cream" className="mt-8 w-full max-w-[340px] lg:mt-11 lg:w-[300px]" />
      </div>
    </section>
  );
}
