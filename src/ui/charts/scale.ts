/** Round axis steps from zero up to at least `max`. */
export function axisTicks(max: number, count = 4): number[] {
  if (!Number.isFinite(max) || max <= 0) return [0, 1];
  const rough = max / count;
  let size = 1;
  while (size * 10 <= rough) size *= 10;
  while (size > rough) size /= 10;
  const step = size * ([1, 2, 2.5, 5, 10].find((factor) => size * factor >= rough) ?? 10);
  const ticks = [0];
  while (ticks[ticks.length - 1] < max - step * 1e-9) ticks.push(ticks.length * step);
  return ticks;
}

/** Short axis numbers: `0`, `150`, `2,500`, `80K`, `1.5M`. */
export function tickText(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toLocaleString('en-US', { maximumFractionDigits: 2 })}M`;
  if (value >= 10_000) return `${(value / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 })}K`;
  return value.toLocaleString('en-US', { maximumFractionDigits: 2 });
}
