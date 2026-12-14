"use client";

import { useLayoutEffect, useRef, useState } from "react";

/** Breathing room above and below the card, in px, by viewport width. */
function gutterFor(width: number) {
  return width < 640 ? 12 : 24;
}

/** How far the stage may grow past its natural size on big screens. */
function maxScaleFor(width: number) {
  if (width >= 1536) return 1.2; // 2xl
  if (width >= 1280) return 1.1; // xl
  return 1;
}

/**
 * Scales its content so it always fits inside the viewport height, keeping
 * the page free of scrolling. It shrinks on short screens and grows a little
 * on xl / 2xl screens so the card does not look lost.
 */
export function FitStage({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState<number | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    const fit = () => {
      // offsetHeight ignores transforms, so this is the natural height
      const natural = el.offsetHeight;
      const width = window.innerWidth;
      const available = window.innerHeight - gutterFor(width) * 2;
      setScale(Math.min(maxScaleFor(width), available / natural));
    };

    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    window.addEventListener("resize", fit);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, []);

  return (
    <div
      ref={ref}
      className={className}
      style={{
        // visible from the first paint; the scale is applied once measured
        transform: scale === null ? undefined : `scale(${scale})`,
        transformOrigin: "center center",
      }}
    >
      {children}
    </div>
  );
}
