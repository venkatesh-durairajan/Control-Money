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

import { positions } from "./model.mjs";
export function comparableHistory({ assets, trades, history = [] }) {
  const ordered = [...trades].sort((a, b) => a.date.localeCompare(b.date));
  const costs = new Map();
  const excluded = [];
  const included = history.filter(point => {
    const count = ordered.filter(t => t.date <= point.date).length;
    if (!costs.has(count)) {
      const rows = positions({ assets, trades: ordered.slice(0, count) });
      costs.set(count, rows.some(r => r.units && r.cost == null)
        ? null : rows.reduce((sum, r) => sum + (r.units ? r.cost : 0), 0));
    }
    const cost = costs.get(count);
    if (cost == null || point.cost == null || Math.abs(cost - point.cost) < 0.005) return true;
    excluded.push({ date: point.date, saved: point.cost, expected: cost });
    return false;
  });
  return { history: included, excluded };
}
