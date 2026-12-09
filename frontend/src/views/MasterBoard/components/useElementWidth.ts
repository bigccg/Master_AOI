// Width of an element, kept up to date with a ResizeObserver; `fallback`
// until it has been measured (or wherever nothing gets measured, as in tests),
// so a chart never renders at 0 px. (Recharts' ResponsiveContainer renders
// nothing before its first measure.) Returns a callback ref, so an element that
// mounts later (the chart appears once its data has loaded) is measured too.
import { useCallback, useEffect, useState } from 'react';

export function useElementWidth<T extends HTMLElement>(fallback: number) {
  const [el, setEl] = useState<T | null>(null);
  const [width, setWidth] = useState(fallback);
  const ref = useCallback((node: T | null) => setEl(node), []);
  useEffect(() => {
    if (!el) return;
    const measure = () => {
      const w = Math.floor(el.getBoundingClientRect().width);
      if (w > 0) setWidth(w);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return [ref, width] as const;
}
