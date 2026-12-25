import Image from "next/image";

// The brown banner at the top of the phone and tablet homepage (chosen design
// F1). "Start a custom order" jumps to the piece grid just below it.
// White button on brown: never burgundy on a dark block (docs/DESIGN.md §2).
export default function HomeBanner() {
  return (
    <div className="relative flex h-64 flex-col items-start rounded-2xl bg-brown px-5 py-6 text-milk md:h-72 md:px-8">
      <h1 className="w-44 font-heading text-2xl font-normal leading-[31px] md:w-72 md:text-[28px] md:leading-9">
        Handmade pieces, <span className="text-[#F0B486]">made just for you</span>
      </h1>
      <p className="mt-2.5 w-42 font-body text-xs leading-[18px] text-peach md:w-64 md:text-sm">
        Pick a piece, tell us your colours.
      </p>
      <a
        href="#custom-pieces"
        className="focus-ring mt-auto inline-flex h-12 items-center rounded-xl bg-white px-[18px] font-body text-[13px] font-medium text-brown hover:bg-milk"
      >
        Start a custom order
      </a>
      <span className="absolute right-3 top-3 block h-[164px] w-[134px] overflow-hidden rounded-xl md:h-[232px] md:w-[200px] md:right-6 md:top-6">
        <Image
          src="/images/hero-slide-2.jpg"
          alt="A striped handmade throw tied with a ribbon and a tag"
          fill
          priority
          sizes="(min-width: 768px) 200px, 134px"
          className="object-cover"
        />
      </span>
    </div>
  );
}
