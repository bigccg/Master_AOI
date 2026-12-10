import { useLayoutEffect, useState, type RefObject } from "react";

/**
 * Open on the requested side, but flip to the other one when the panel would run past the edge
 * of the area that scrolls (or clips) it. Returns `flipped`.
 */
export function usePanelFlip(
  isOpen: boolean,
  alignRight: boolean,
  wrapRef: RefObject<HTMLElement | null>,
  panelRef: RefObject<HTMLElement | null>,
) {
  const [flipped, setFlipped] = useState(false);

  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    const panel = panelRef.current;
    if (!isOpen || !wrap || !panel) return;
    let area: HTMLElement | null = wrap.parentElement;
    while (area && getComputedStyle(area).overflowX === "visible") area = area.parentElement;
    const w = wrap.getBoundingClientRect();
    const left = area ? area.getBoundingClientRect().left : 0;
    const right = area ? left + area.clientWidth : document.documentElement.clientWidth;
    const fitsLeft = w.left + panel.offsetWidth <= right;
    const fitsRight = w.right - panel.offsetWidth >= left;
    setFlipped(alignRight ? !fitsRight && fitsLeft : !fitsLeft && fitsRight);
  }, [isOpen, alignRight, wrapRef, panelRef]);

  return flipped;
}
