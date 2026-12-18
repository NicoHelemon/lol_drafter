/** Left inverse CDF and lower expected shortfall on a discrete distribution.
 * Weights need not sum to one after conditioning on a composition.
 */
export function weightedQuantiles(scores: Float64Array, weights: Float64Array) {
  const order = Uint32Array.from(scores, (_, i) => i).sort((a, b) => scores[a] - scores[b]);
  // Use the same compensated sum for the total and each prefix. A naive
  // total can drift by many ulps even when the prefix is compensated.
  let mass = 0, correction = 0;
  function add(weight: number) {
    const y = weight - correction;
    const next = mass + y;
    correction = (next - mass) - y;
    mass = next;
  }
  for (const i of order) add(weights[i]);
  const total = mass;
  mass = correction = 0;

  // Allow a few relative rounding units for normalization, summation and
  // threshold multiplication. No absolute probability floor or score rounding.
  const reached = (target: number) => mass >= target || target - mass <= 4 * Number.EPSILON * target;
  const lower = total * 0.1;
  let q10: number | undefined, median: number | undefined, tail = 0;
  for (const i of order) {
    const previous = mass;
    add(weights[i]);
    if (q10 === undefined) {
      // Split the boundary atom, including when rounding snaps it to Q10.
      if (reached(lower)) {
        q10 = scores[i];
        tail += (lower - previous) * scores[i];
      } else {
        tail += weights[i] * scores[i];
      }
    }
    if (median === undefined && reached(total * 0.5)) median = scores[i];
    if (reached(total * 0.9)) {
      return {q10: q10!, median: median!, q90: scores[i], worst10Average: tail / lower};
    }
  }
  throw Error('Invalid weighted distribution');
}
