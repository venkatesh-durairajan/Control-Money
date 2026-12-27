import { positions } from "./model.mjs";
import { performance } from "./returns.mjs";

export function dailyReturn(history = [], trades, today) {
  const previous = new Date(Date.parse(today) - 86400000).toISOString().slice(0, 10);
  const start = history.find(h => h.date === previous);
  const end = history.find(h => h.date === today);
  return start && end ? performance([start, end], trades) : null;
}

// Treat the opening position as a single purchase. Later trades don't
// change the price return on those original units.
export function openingCagr(asset, today) {
  if (!asset?.purchaseDate || !(asset.units > 0 && asset.cost > 0 && asset.price > 0))
    return null;
  const days = (Date.parse(today) - Date.parse(asset.purchaseDate)) / 86400000;
  if (!(days >= 365)) return null;
  const rate = (asset.units * asset.price / asset.cost) ** (365 / days) - 1;
  return Number.isFinite(rate) ? rate : null;
}

export function comparableHistory({ assets, trades, history = [] }) {
  const ordered = [...trades].sort((a, b) => a.date.localeCompare(b.date));
  const groups = new Map();
  const missing = [];
  const included = [];
  for (const point of history) {
    if (point.date < "2027-01-01") continue;
    const count = ordered.filter(t => t.date <= point.date).length;
    if (!groups.has(count)) {
      const rows = positions({ assets, trades: ordered.slice(0, count) }).filter(r => r.units);
      const cost = rows.some(r => r.cost == null) ? null : rows.reduce((n, r) => n + r.cost, 0);
      groups.set(count, { rows, cost });
    }
    const { rows, cost } = groups.get(count);
    // Older snapshots only contain totals. Never substitute today's prices.
    if (point.prices == null) {
      if (cost != null && point.cost != null && Math.abs(cost - point.cost) >= 0.005)
        missing.push(point.date);
      else included.push(point);
      continue;
    }
    const price = r => point.prices[r.id];
    if (rows.some(r => !Number.isFinite(price(r)) || price(r) <= 0)) {
      missing.push(point.date);
      continue;
    }
    const value = rows.reduce((n, r) => n + r.units * price(r), 0);
    included.push({ ...point, value, cost, gain: cost == null ? null : value - cost });
  }
  return { history: included, missing };
}
