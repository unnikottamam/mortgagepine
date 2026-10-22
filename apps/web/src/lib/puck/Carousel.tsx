"use client";

import { useState } from "react";

type Slide = { url?: string; caption?: string };

// A simple image slider/carousel. Works server-rendered (first slide) and
// hydrates for prev/next + dots.
export function Carousel({ slides }: { slides: Slide[] }) {
  const items = (slides ?? []).filter((s) => s.url);
  const [i, setI] = useState(0);
  if (!items.length) return null;
  const idx = ((i % items.length) + items.length) % items.length;
  const cur = items[idx];

  return (
    <div className="relative overflow-hidden rounded-2xl border">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={cur.url} alt={cur.caption ?? ""} className="h-64 w-full object-cover sm:h-96" />
      {cur.caption && (
        <div className="bg-background/80 text-foreground absolute bottom-0 w-full px-4 py-2 text-sm backdrop-blur">
          {cur.caption}
        </div>
      )}
      {items.length > 1 && (
        <>
          <button
            type="button" aria-label="Previous"
            onClick={() => setI(idx - 1)}
            className="bg-background/80 text-foreground absolute top-1/2 left-2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-lg shadow"
          >‹</button>
          <button
            type="button" aria-label="Next"
            onClick={() => setI(idx + 1)}
            className="bg-background/80 text-foreground absolute top-1/2 right-2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-lg shadow"
          >›</button>
          <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5">
            {items.map((_, n) => (
              <span key={n} className={`h-1.5 w-1.5 rounded-full ${n === idx ? "bg-primary" : "bg-foreground/30"}`} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
