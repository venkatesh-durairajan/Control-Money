import { sum } from "./model.mjs";
export const names = [
  "United States",
  "Developed ex-US & AU",
  "Australia",
  "Emerging markets",
  "Precious metals",
];
export const funds = ["EXUS", "BEMG"];
export const validWeights = (w) =>
  w.length === 5 &&
  w.every((x) => Number.isFinite(x) && x >= 0) &&
  Math.abs(sum(w) - 100) < 1e-6;
export function preset(hash) {
  if (!hash.startsWith("#plan=")) return null;
  const v = hash.slice(6).split(",").map(Number);
  if (
    !validWeights(v.slice(2)) ||
    !v.slice(0, 2).every((x) => Number.isFinite(x) && x >= 0 && x <= 1e7)
  )
    return null;
  return { monthly: v.slice(0, 2), targets: v.slice(2) };
}
export function weights(a, overrides) {
  if (a.type === "Metal") return [0, 0, 0, 0, 100];
  if (overrides[a.id]) return overrides[a.id];
  if (a.id === "EXUS") return [0, 100, 0, 0, 0];
  if (a.id === "BEMG") return [0, 0, 0, 100, 0];
  return [a.weights[0] || 0, 0, a.weights[1] || 0, 0, 0];
}
export function purchase(budget, price) {
  if (!budget) return { units: 0, spent: 0, left: 0 };
  if (!(price > 0)) return null;
  const units = Math.floor((budget + 1e-9) / price);
  return {
    units,
    spent: units * price,
    left: Math.max(0, budget - units * price),
  };
}
export function allocation(rows, targets, overrides, spent) {
  const value = sum(rows.map((a) => a.value || 0)),
    total = sum(spent);
  const buckets = names.map((name, i) => {
    const now = sum(
      rows.map((a) => ((a.value || 0) * weights(a, overrides)[i]) / 100),
    );
    const flow = sum(
      funds.map((id, j) => (spent[j] * weights({ id }, overrides)[i]) / 100),
    );
    const target = targets[i] / 100;
    return {
      name,
      now,
      flow,
      gap: value * target - now,
      after: (now + flow) / (value + total),
      deficit: Math.max(0, (value + total) * target - now),
      target,
    };
  });
  const unknown = Math.max(0, value - sum(buckets.map((b) => b.now)));
  const full =
    funds.every((id) => validWeights(weights({ id }, overrides))) &&
    unknown < 0.005 &&
    rows.every((a) => a.value != null);
  const deficit = sum(buckets.map((b) => b.deficit));
  for (const b of buckets)
    b.split = deficit ? (total * b.deficit) / deficit : 0;
  // First month in which all buckets are within one percentage point.
  let months = null;
  if (full && value + total > 0)
    for (let m = value ? 0 : 1; m <= 360; m++) {
      if (
        buckets.every(
          (b) =>
            Math.abs((b.now + m * b.flow) / (value + m * total) - b.target) <=
            0.010000001,
        )
      ) {
        months = m;
        break;
      }
    }
  return { buckets, unknown, value, full, months };
}
export function growth(value, monthly, rate, years) {
  const factor = (1 + rate / 100) ** (1 / 12);
  const points = [value],
    goals = [500000, 1000000, 2000000].map((goal) => ({
      goal,
      month: value >= goal ? 0 : null,
    }));
  for (let m = 1; m <= years * 12; m++) {
    value = value * factor + monthly;
    if (m % 12 === 0) points.push(value);
    for (const g of goals) if (g.month === null && value >= g.goal) g.month = m;
  }
  return { points, goals };
}
export function monthAfter(date, offset) {
  const d = new Date(date.slice(0, 7) + "-01");
  d.setUTCMonth(d.getUTCMonth() + offset);
  return d.toISOString().slice(0, 7);
}
export function fiscalPlan(first, today) {
  const year = Number(today.slice(0, 4)) + (today.slice(5, 7) > "06" ? 1 : 0);
  const start = Math.max(
    (year - 1) * 12 + 7,
    Number(first.slice(0, 4)) * 12 + Number(first.slice(5)),
  );
  return { year, count: Math.max(0, year * 12 + 7 - start) };
}
