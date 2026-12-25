export function scale(values: readonly number[], smallest: number): { ticks: number[]; domain: [number, number] } {
  const top = Math.max(0, ...values);
  const bottom = Math.min(0, ...values);
  const least = Math.max((top - bottom) / 5, smallest);
  const power = 10 ** Math.floor(Math.log10(least));
  const step = ([1, 2, 5].find((digit) => digit * power >= least) ?? 10) * power;
  const [from, to] = [Math.floor(bottom / step), Math.max(Math.ceil(top / step), 1)];
  return { ticks: Array.from({ length: to - from + 1 }, (_item, index) => (from + index) * step), domain: [from * step, to * step] };
}
