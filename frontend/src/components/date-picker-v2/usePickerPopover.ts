import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

// Open / close and placement shared by DatePickerV2 and DatePickerM.
//
// - Click outside or Esc closes (Esc hands focus back to the trigger).
// - In place (default): the panel hangs under the trigger on the requested
//   side and flips to the other side when it would run past the edge of the
//   nearest area that scrolls or clips it.
// - portal: the panel is rendered into <body> with position: fixed, so a
//   clipping ancestor (e.g. a modal box) can't cut it off. It sits under the
//   trigger, above it when there's no room below, kept inside the window, and
//   follows scrolling / resizing.

interface Options {
  alignRight: boolean;
  portal: boolean;
  // Anything that changes the panel's size while open (view, month shown…),
  // so portal placement is measured again.
  layoutKey?: unknown;
}

export function usePickerPopover({ alignRight, portal, layoutKey }: Options) {
  const [isOpen, setIsOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [flipped, setFlipped] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  const close = useCallback(() => setIsOpen(false), []);

  // Portal placement.
  useLayoutEffect(() => {
    if (!portal) {
      setPos(null);
      return;
    }
    // Closed: keep the last position. The panel fades out for 0.22s, and
    // resetting to null would send it to top:0 / left:0 (the window's corner)
    // for that fade. Opening measures again before paint.
    if (!isOpen) return;
    const place = () => {
      const wrap = wrapRef.current;
      const panel = panelRef.current;
      if (!wrap || !panel) return;
      const r = wrap.getBoundingClientRect();
      const w = panel.offsetWidth;
      const h = panel.offsetHeight;
      let left = alignRight ? r.right - w : r.left;
      left = Math.max(8, Math.min(left, window.innerWidth - w - 8));
      let top = r.bottom + 8;
      if (top + h > window.innerHeight - 8 && r.top - 8 - h >= 8) top = r.top - 8 - h;
      top = Math.max(8, Math.min(top, window.innerHeight - h - 8));
      setPos({ top, left });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [portal, isOpen, alignRight, layoutKey]);

  // In-place flip.
  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    const panel = panelRef.current;
    if (portal || !isOpen || !wrap || !panel) return;
    let area: HTMLElement | null = wrap.parentElement;
    while (area && getComputedStyle(area).overflowX === "visible") area = area.parentElement;
    const w = wrap.getBoundingClientRect();
    const left = area ? area.getBoundingClientRect().left : 0;
    const right = area ? left + area.clientWidth : document.documentElement.clientWidth;
    const fitsLeft = w.left + panel.offsetWidth <= right;
    const fitsRight = w.right - panel.offsetWidth >= left;
    setFlipped(alignRight ? !fitsRight && fitsLeft : !fitsLeft && fitsRight);
  }, [isOpen, alignRight, portal]);

  // Click outside / Esc.
  useEffect(() => {
    if (!isOpen) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!wrapRef.current?.contains(t) && !panelRef.current?.contains(t)) setIsOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation(); // don't also close a modal the picker sits in
      setIsOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [isOpen]);

  const panelClass = [
    "dpv2-panel",
    isOpen ? "open" : "",
    portal ? "is-portal" : alignRight !== flipped ? "align-right" : "",
  ].filter(Boolean).join(" ");

  const panelStyle: React.CSSProperties | undefined = portal
    ? { position: "fixed", top: pos?.top ?? 0, left: pos?.left ?? 0, right: "auto", visibility: pos ? "visible" : "hidden" }
    : undefined;

  const renderPanel = (node: React.ReactElement) => (portal ? createPortal(node, document.body) : node);

  return { isOpen, setIsOpen, close, wrapRef, panelRef, triggerRef, panelClass, panelStyle, renderPanel };
}
