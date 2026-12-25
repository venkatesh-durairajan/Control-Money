import { positions, sum } from "./model.mjs";
export function estimate(data, feed, today, start, range) {
  const holdings = positions(data).filter((a) => a.type !== "Metal");
  const missing = holdings
    .filter((a, i) => i >= 30 || feed?.missing.includes(a.id))
    .map((a) => a.id);
  const available = holdings.filter((a) => !missing.includes(a.id));
  if (!feed || !available.length) return null;
  const cutoff = new Date(today);
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 1);
  const since = cutoff.toISOString().slice(0, 10);
  const items = feed.items
    .filter(
      (e) =>
        (range
          ? e.ex >= range.from && e.ex <= range.to
          : e.ex > since && e.ex <= today) &&
        available.some((a) => a.id === e.id),
    )
    .map((e) => {
      const row = positions({
        ...data,
        trades: data.trades.filter((t) => t.date < e.ex),
      }).find((a) => a.id === e.id);
      return { ...e, units: row.units, amount: row.units * e.rate };
    });
  const annual = sum(items.map((e) => e.amount));
  const fy = sum(
    items.filter((e) => e.ex >= start + "-07-01").map((e) => e.amount),
  );
  const market = sum(available.map((a) => a.value || 0));
  const trailing = sum(
    items.map((e) => e.rate * available.find((a) => a.id === e.id).units),
  );
  return {
    annual,
    fy,
    items,
    missing,
    yield:
      market && available.every((a) => a.value != null) && !missing.length
        ? trailing / market
        : null,
  };
}
