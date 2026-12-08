"use client";

import { useEffect, useRef } from "react";

/**
 * Seitlich scrollende Reihe (Award-Detail „Die Reihe“): springt beim Öffnen
 * zur aktuellen Stufe (`aria-current`) und blendet die Kante aus, an der es
 * weitergeht, damit man sieht, dass sich die Reihe wischen lässt.
 */
export function RiderLadder({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const cur = el.querySelector<HTMLElement>("[aria-current]");
    // Nur seitlich verschieben: scrollIntoView würde auch die Seite nach unten ziehen.
    if (cur) el.scrollLeft = cur.offsetLeft - el.offsetLeft - (el.clientWidth - cur.offsetWidth) / 2;
    const mark = () => {
      const start = el.scrollLeft > 4;
      const end = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
      const more = start && end ? "both" : start ? "start" : end ? "end" : "";
      if (more) el.dataset.more = more;
      else delete el.dataset.more;
    };
    mark();
    el.addEventListener("scroll", mark, { passive: true });
    window.addEventListener("resize", mark);
    return () => {
      el.removeEventListener("scroll", mark);
      window.removeEventListener("resize", mark);
    };
  }, []);

  return (
    <div ref={ref} className="rd-aw-ladder">
      {children}
    </div>
  );
}
