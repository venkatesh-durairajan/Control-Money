import { funds } from "./plan.mjs";

export const firstMonth = "2027-01";

export function schedule(plan, monthly, today) {
  const current = today.slice(0, 7);
  const history = { [firstMonth]: plan?.monthly ?? monthly, ...plan?.schedule };
  history[current < firstMonth ? firstMonth : current] = monthly;
  return history;
}

export function contributions(trades, history, year, today) {
  const changes = Object.keys(history).sort().reverse();
  const buys = trades.filter(t => t.action === "Buy" && t.date <= today);
  return Array.from({ length: 12 }, (_, i) => {
    const month = year + "-" + String(i + 1).padStart(2, "0");
    const target = history[changes.find(k => k <= month)] ?? [0, 0];
    const actual = funds.map(id => buys.reduce((amount, t) =>
      t.id === id && t.date.startsWith(month)
        ? amount + Math.round(t.units * t.price * 100)
        : amount, 0) / 100);
    const remaining = target.map((n, j) => Math.max(0, Math.round((n - actual[j]) * 100) / 100));
    return { month, target, actual, remaining, future: month > today.slice(0, 7) };
  });
}
