/** The smallest "round" number (1, 2, 2.5 or 5 × 10^n) that is at least the value; 1 for zero. */
export function niceMaximum(value: number): number {
  if (value <= 0) {
    return 1;
  }
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find((candidate) => candidate * magnitude >= value) ?? 10;
  return step * magnitude;
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}
