// One motion for the whole sidebar (user 2026-12-07: smooth, no bounce):
// - the drawer animates its width only; everything inside stays mounted and
//   fades / slides with opacity + transform (GPU-cheap, no layout jumps);
// - one ease-out curve without overshoot (easeOutQuint: fast start, long soft
//   landing; control points inside 0..1, so nothing passes its end value);
// - labels appear a little after the drawer starts opening and leave quickly
//   when it closes, so text never shows squeezed into a narrow drawer;
// - prefers-reduced-motion: motion-reduce:transition-none on every element.
import type { CSSProperties } from "react";

export const DRAWER_EASE = "cubic-bezier(0.22,1,0.36,1)";
export const DRAWER_MS = 320;

// Label / chevron / logo text next to an icon.
export function fadeStyle(visible: boolean, shiftPx = -6): CSSProperties {
  return {
    opacity: visible ? 1 : 0,
    transform: visible ? "translateX(0)" : `translateX(${shiftPx}px)`,
    transitionProperty: "opacity, transform",
    transitionTimingFunction: DRAWER_EASE,
    transitionDuration: visible ? `${DRAWER_MS}ms` : "140ms",
    transitionDelay: visible ? "70ms" : "0ms",
  };
}

export const FADE_CLASS = "whitespace-nowrap motion-reduce:transition-none";
