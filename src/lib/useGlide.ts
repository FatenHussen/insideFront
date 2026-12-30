import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';

interface Box { x: number; y: number; w: number; h: number }

/** Last position per group, so the highlight still glides when a route change remounts the group. */
const last = new Map<string, Box>();

const same = (a: Box | null, b: Box) => !!a && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;

/**
 * One highlight that slides to the active item instead of each item switching its own on and
 * off. Put `ref` on the (positioned) container and `style` on an absolutely placed element
 * inside it. The active item is the one marked aria-current="page" or aria-checked="true".
 */
export function useGlide<T extends HTMLElement>(group?: string) {
  const ref = useRef<T>(null);
  const [box, setBox] = useState<Box | null>(() => (group ? last.get(group) ?? null : null));

  // Runs after every render: the active item is marked by the router or the caller, not here.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const active = el.querySelector<HTMLElement>('[aria-current="page"], [aria-checked="true"]');
      if (!active) { setBox(null); return; }
      const next = { x: active.offsetLeft, y: active.offsetTop, w: active.offsetWidth, h: active.offsetHeight };
      // Hidden (e.g. the desktop sidebar on a phone): nothing to measure yet.
      if (!next.w) return;
      if (group) last.set(group, next);
      setBox((prev) => (same(prev, next) ? prev : next));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  });

  const style: CSSProperties = box
    ? { transform: `translate(${box.x}px, ${box.y}px)`, width: box.w, height: box.h }
    : { opacity: 0 };
  return { ref, style };
}
