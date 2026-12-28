import { useEffect, useState, type RefObject } from 'react';

/**
 * Width of a chart's box and the size of one `rem`, both in pixels. Watching a probe that is 1rem
 * wide means the chart is also redrawn when the player turns bigger text on.
 */
export function useChartSize(box: RefObject<HTMLElement | null>, probe: RefObject<HTMLElement | null>): { width: number; rem: number } {
  const [size, setSize] = useState({ width: 640, rem: 16 });
  useEffect(() => {
    if (typeof ResizeObserver !== 'function') return;
    const measure = () => {
      const width = box.current?.clientWidth || 640;
      const rem = probe.current?.offsetWidth || 16;
      setSize((old) => (old.width === width && old.rem === rem ? old : { width, rem }));
    };
    const observer = new ResizeObserver(measure);
    if (box.current) observer.observe(box.current);
    if (probe.current) observer.observe(probe.current);
    measure();
    return () => observer.disconnect();
  }, [box, probe]);
  return size;
}
