import { breakdown } from "./exposure.mjs";

export function statusFor(actual, target) {
  if (!target) return "No target";
  if (!Number.isFinite(actual)) return "Unavailable";
  if (Math.abs(actual - target) <= 1 + 1e-9) return "On target";
  return actual < target ? "Underweight" : "Overweight";
}

export function contributors(rows, mix, index, total) {
  if (!(total > 0)) return [];
  return rows.filter(row => row.value > 0).map(row => {
    const weight = breakdown(row, mix)[index];
    return { id: row.id, weight, share: weight * row.value / total };
  }).filter(item => item.weight > 1e-9).sort((a,b) => b.share - a.share);
}
