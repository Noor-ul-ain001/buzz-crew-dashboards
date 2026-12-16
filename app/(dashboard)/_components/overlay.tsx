"use client";

import { createPortal } from "react-dom";
import type { ReactNode } from "react";

/**
 * `.bz-window` has `backdrop-filter`, which makes it the containing block for
 * `position: fixed` descendants — an overlay inside it would be sized to the
 * whole window box (full page height) instead of the viewport. Portalling to
 * <body> pins it to the viewport again.
 *
 * Overlays only render after a user interaction, so `document` always exists
 * by the time this runs; the guard covers the server render.
 */
export function Overlay({ children }: { children: ReactNode }) {
  if (typeof document === "undefined") return null;
  return createPortal(children, document.body);
}
