import Image from "next/image";
import { cn } from "@/components/ui/cn";

// "The bespoke process" (chosen design F1). Wording is the owner's, exactly.
const STEPS = [
  {
    text: "Choose your piece, preferred colours and desired date.",
    image: "/images/our-story.jpg",
    alt: "A ball of wine red yarn beside a chunky knit throw",
  },
  {
    text: "Your piece is thoughtfully handcrafted in Ireland.",
    image: "/images/hero-slide-1.jpg",
    alt: "A hand holding a black crochet basket",
  },
];

export default function BespokeProcess({ className }: { className?: string }) {
  return (
    <section aria-labelledby="bespoke-heading" className={cn("rounded-2xl bg-white p-5", className)}>
      <h2 id="bespoke-heading" className="mb-3.5 font-heading text-base font-medium leading-[22px] text-brown md:text-xl md:leading-7">
        The bespoke process
      </h2>
      <ol className="flex flex-col gap-3">
        {STEPS.map((s) => (
          <li key={s.text} className="flex items-center gap-3.5">
            <span className="relative block h-[72px] w-[72px] shrink-0 overflow-hidden rounded-xl bg-peach">
              <Image src={s.image} alt={s.alt} fill sizes="72px" className="object-cover" />
            </span>
            <p className="font-body text-[13px] leading-[19px] text-brown text-pretty">{s.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
