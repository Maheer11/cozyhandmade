"use client";

// Desktop homepage "Your colours" card (design E). The colours are kept for
// the piece the customer picks next (lib/custom-order/draft), then the
// button goes to the piece grid.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { savePreferredColours } from "@/lib/custom-order/draft";
import { ArrowRight } from "./ui";

export default function ColoursCard() {
  const router = useRouter();
  const [colours, setColours] = useState("");

  return (
    <div className="rounded-[30px] bg-white px-[26px] pb-6 pt-[26px]">
      <h2 className="font-heading text-[22px] font-medium leading-[29px] tracking-[-0.01em] text-brown">Your colours</h2>
      <label htmlFor="home-colours" className="mb-[18px] mt-1.5 block font-body text-sm leading-[21px] text-stone">
        Tell us the colours you&apos;d like.
      </label>
      <textarea
        id="home-colours"
        maxLength={200}
        value={colours}
        onChange={(e) => setColours(e.target.value)}
        placeholder="Type your colours here"
        className="block h-24 w-full resize-none rounded-[18px] border border-[#7A6A62] bg-white px-4 py-3 font-body text-base leading-6 text-brown placeholder:text-[#7A6A62]/70 focus:border-2 focus:border-brown focus:px-[15px] focus:py-[11px] focus:outline-none"
      />
      <button
        type="button"
        onClick={() => {
          savePreferredColours(colours);
          router.push("/custom-order");
        }}
        className="focus-ring mt-3.5 inline-flex h-[52px] items-center gap-4 rounded-pill border-[1.5px] border-brown px-[26px] font-body text-[15px] font-medium text-brown transition-colors hover:bg-brown hover:text-cream"
      >
        Start with these colours <ArrowRight />
      </button>
    </div>
  );
}
