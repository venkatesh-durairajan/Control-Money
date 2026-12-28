import { sum } from "./model.mjs";

const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 86400000;
const cashFlow = (t) =>
  t.action === "DRP"
    ? 0
    : (t.action === "Buy" ? 1 : -1) * t.units * t.price + t.fee;

// Solve in log-rate space. Suppress ambiguous non-conventional cash flows.
export function performance(points, trades, { fullYear = false } = {}) {
  if (points.length < 2) return null;
  const a = points[0],
    b = points.at(-1);
  const span = days(a.date, b.date);
  if (!(span > 0)) return null;
  const events = trades.filter((t) => t.date > a.date && t.date <= b.date);
  const net = sum(events.map(cashFlow));
  const income = sum(
    events
      .filter((t) => t.action === "DRP" && t.date >= "2027-01-01")
      .map((t) => t.amount),
  );
  const gain = b.value - a.value - net;
  const capital =
    a.value +
    sum(events.map((t) => (cashFlow(t) * days(t.date, b.date)) / span));
  const flows = new Map([
    [a.date, -a.value],
    [b.date, b.value],
  ]);
  for (const t of events)
    flows.set(t.date, (flows.get(t.date) || 0) - cashFlow(t));
  const series = [...flows]
    .sort(([x], [y]) => x.localeCompare(y))
    .filter(([, v]) => v);
  const firstPositive = series.findIndex(([, v]) => v > 0);
  let xirr = null;
  if (
    (fullYear || span >= 365) &&
    firstPositive > 0 &&
    series.slice(firstPositive).every(([, v]) => v > 0)
  ) {
    const npv = (r) =>
      sum(
        series.map(
          ([date, v]) => v * Math.exp((-r * days(a.date, date)) / 365),
        ),
      );
    let low = -12,
      high = 12;
    if (npv(low) > 0 && npv(high) < 0) {
      for (let i = 0; i < 80; i++) {
        const mid = (low + high) / 2;
        if (npv(mid) > 0) low = mid;
        else high = mid;
      }
      xirr = Math.expm1((low + high) / 2);
    }
  }
  const cagr =
    span >= 365 && a.value > 0 && b.value >= 0
      ? (b.value / a.value) ** (365 / span) - 1
      : null;
  return {
    net, income, gain,
    rate: capital > 0 ? gain / capital : null,
    xirr,
    cagr: Number.isFinite(cagr) ? cagr : null,
  };
}

// FIFO outside the portfolio's average-cost display. Never invent an opening date.
export function disposals(data) {
  const lots = new Map(
    data.assets.map((a) => [
      a.id,
      a.units
        ? [
            {
              units: a.units,
              basis: a.cost > 0 ? a.cost / a.units : null,
              date: null,
            },
          ]
        : [],
    ]),
  );
  const result = [];
  for (const t of [...data.trades].sort((a, b) =>
    a.date.localeCompare(b.date),
  )) {
    const queue = lots.get(t.id);
    if (t.action !== "Sell") {
      if (!t.included && t.units)
        queue.push({
          date: t.date,
          units: t.units,
          basis: t.price + t.fee / t.units,
        });
      continue;
    }
    let left = t.units;
    while (left > 1e-9 && queue.length) {
      const lot = queue[0],
        units = Math.min(left, lot.units);
      const gain =
        lot.basis == null
          ? null
          : units * (t.price - t.fee / t.units - lot.basis);
      const anniversary =
        lot.date && String(+lot.date.slice(0, 4) + 1) + lot.date.slice(4);
      result.push({
        date: t.date,
        id: t.id,
        units,
        gain,
        acquired: lot.date,
        eligible: anniversary ? t.date > anniversary : null,
      });
      left -= units;
      lot.units -= units;
      if (lot.units < 1e-9) queue.shift();
    }
  }
  return result;
}

export function taxEstimate(lots) {
  if (lots.some((l) => l.gain == null || (l.gain > 0 && l.eligible == null)))
    return null;
  const losses = -sum(lots.map((l) => Math.min(0, l.gain)));
  const direct = sum(lots.map((l) => (!l.eligible ? Math.max(0, l.gain) : 0)));
  const long = sum(lots.map((l) => (l.eligible ? Math.max(0, l.gain) : 0)));
  return (
    Math.max(0, direct - losses) +
    Math.max(0, long - Math.max(0, losses - direct)) / 2
  );
}
