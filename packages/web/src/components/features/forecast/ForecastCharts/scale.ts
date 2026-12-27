const MOST_STEPS = 5;
const TENFOLD = 10;
const HALF = TENFOLD / 2;
const ROUND_DIGITS = [1, 2, HALF];

interface Scale {
  ticks: number[];
  domain: [number, number];
}

function roundStep(least: number): number {
  const power = TENFOLD ** Math.floor(Math.log10(least));
  return (ROUND_DIGITS.find((digit) => digit * power >= least) ?? TENFOLD) * power;
}

export function scale(values: readonly number[], smallest: number): Scale {
  const top = Math.max(0, ...values);
  const bottom = Math.min(0, ...values);
  const step = roundStep(Math.max((top - bottom) / MOST_STEPS, smallest));
  const from = Math.floor(bottom / step);
  const to = Math.max(Math.ceil(top / step), 1);
  return {
    ticks: Array.from({ length: to - from + 1 }, (_item, index) => (from + index) * step),
    domain: [from * step, to * step],
  };
}
