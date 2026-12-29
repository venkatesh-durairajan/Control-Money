import { positions } from "./model.mjs";
import { performance } from "./returns.mjs";

function dailyPoints(history, today) {
  const previous = new Date(Date.parse(today) - 86400000).toISOString().slice(0, 10);
  const start = history.find(h => h.date === previous);
  const end = history.find(h => h.date === today);
  return [start, end];
}

export function dailyReturn(history = [], trades, today) {
  const [start, end] = dailyPoints(history, today);
  return start && end ? performance([start, end], trades) : null;
}

export function dailyHoldings(history, { assets, trades }, today) {
  const results = new Map();
  const points = dailyPoints(history, today);
  if (!points.every(p => p?.prices)) return results;

  // Use the units held on each date, including sales and reinvestments.
  const [before, after] = points.map(p =>
    positions({ assets, trades: trades.filter(t => t.date <= p.date) })
  );
  const events = trades.filter(t => t.date === today);
  for (const [i, { id }] of before.entries()) {
    const flows = events.filter(t => t.id === id);
    if (!before[i].units && !after[i].units && !flows.length) continue;
    const values = points.map(({ date, prices }, index) => {
      const units = index ? after[i].units : before[i].units;
      const price = prices[id];
      const value = !units ? 0 : Number.isFinite(price) && price > 0 ? units * price : null;
      return { date, value };
    });
    if (values.every(p => p.value != null)) results.set(id, performance(values, flows));
  }
  return results;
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

// Daily comparisons can cross the reporting baseline, including 31 Dec to 1 Jan.
export function dailySummary(data, today) {
  const pair = dailyPoints(data.history ?? [], today).filter(Boolean);
  const { history } = comparableHistory({ ...data, history: pair }, "");
  return {
    daily: dailyReturn(history, data.trades, today),
    changes: dailyHoldings(history, data, today),
  };
}

export function comparableHistory({ assets, trades, history = [] }, from = "2027-01-01") {
  const ordered = [...trades].sort((a, b) => a.date.localeCompare(b.date));
  const groups = new Map();
  const missing = [];
  const included = [];
  for (const point of history) {
    if (point.date < from) continue;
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

export function asxMovement(rows, quotes) {
  const held = rows.filter(r => r.units > 0 && r.type !== "Metal");
  if (!held.length) return null;
  const first = quotes[held[0].id];
  let base = 0, gain = 0;
  for (const row of held) {
    const q = quotes[row.id];
    if (!q?.close || q.price !== row.price || q.source !== row.source ||
        q.session !== first.session || q.closeDate !== first.closeDate) return null;
    base += row.units * q.close;
    gain += row.units * (q.price - q.close);
  }
  return { gain, rate: gain / base, session: first.session, closeDate: first.closeDate };
}
