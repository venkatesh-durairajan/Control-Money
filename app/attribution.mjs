import { rangeStart } from "./history.mjs";
import { positions, sum } from "./model.mjs";
import { holdingGroups } from "./groups.mjs";
import { performance } from "./returns.mjs";

// Use one Sydney closing date for both groups. Reassign history when a
// holding moves groups, keeping its trades and starting value together.
export function attribution({ assets, trades, history = [] }, today) {
  const first = history.find(h => h.date >= "2027-01-01" && h.date <= today && h.prices);
  const dated = trades.filter(t => t.date <= today);
  const current = positions({ assets, trades: dated });
  const opening = first ? positions({
    assets, trades: dated.filter(t => t.date <= first.date),
  }) : [];
  const starts = new Map(opening.map(r => [r.id,
    r.units ? r.units * first.prices[r.id] : 0,
  ]));

  function measure(members) {
    if (!first || members.some(r => r.value == null)) return null;
    const ids = new Set(members.map(r => r.id));
    const events = dated.filter(t => ids.has(t.id) && t.date > first.date);
    const start = sum(members.map(r => starts.get(r.id)));
    if (!Number.isFinite(start)) return null;
    const end = sum(members.map(r => r.value));
    const result = performance([{ date: first.date, value: start }, { date: today, value: end }], events);
    if (!result) return null;
    // An empty holding may predate the first actual contribution by years.
    if (!start) {
      const buy = events.filter(t => t.action === "Buy").map(t => t.date).sort()[0];
      if (!buy || Date.parse(today) - Date.parse(buy) < 365 * 86400000) result.xirr = null;
    }
    return result;
  }

  return {
    from: first?.date,
    to: today,
    holdings: new Map(current.map(r => [r.id, measure([r])?.xirr])),
    groups: holdingGroups(current).map(g => ({
      name: g.name, value: g.partial ? null : g.value, result: measure(g.members),
    })),
  };
}

export const pricePeriods = ["1M", "3M", "6M", "1Y"];

export function priceReturns({ id, price }, history, today) {
  const points = history.filter(h => h.date >= "2027-01-01" && h.date <= today &&
    Number.isFinite(h.prices?.[id]) && h.prices[id] > 0);
  const valid = Number.isFinite(price) && price > 0;
  const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 86400000;
  const periods = pricePeriods.map(period => {
    const cutoff = rangeStart(period, today);
    const start = points.findLast(h => h.date <= cutoff);
    if (!valid || !start || days(start.date, cutoff) > 5) return null;
    return price / start.prices[id] - 1;
  });
  const first = points[0];
  const span = first && days(first.date, today);
  const cagr = valid && span >= 365
    ? (price / first.prices[id]) ** (365 / span) - 1 : null;
  return { periods, cagr, from: first?.date };
}
