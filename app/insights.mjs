import { performance } from "./returns.mjs";
const aliases = new Map(
  Object.entries({
    "GOOGL US": "GOOG US",
    "ASML US": "ASML NA",
    "TSM US": "2330 TT",
    "BABA US": "9988 HK",
    "JD US": "9618 HK",
    "BIDU US": "9888 HK",
    "ASX US": "3711 TT",
    "TME US": "1698 HK",
    "INFY US": "INFY IN",
    "WIT US": "WIPRO IN",
    "FOXA US": "FOX US",
    "NWSA US": "NWS US",
  }),
);
const descending = (a, b) => b.value - a.value;
export function analyse(rows, funds) {
  const held = rows.filter((a) => a.units > 0);
  const ranked = held.filter((a) => a.value != null).sort(descending);
  const total = ranked.reduce((n, a) => n + a.value, 0);
  const companies = new Map(),
    baskets = [],
    sectors = new Map(),
    unknown = [];
  const add = (key, v) => sectors.set(key, (sectors.get(key) || 0) + v);
  const directory = new Map();
  for (const fund of Object.values(funds))
    for (const [ticker, name, sector] of fund.stocks) {
      const key = aliases.get(ticker) || ticker;
      if (!directory.has(key) || sector !== "Unclassified")
        directory.set(key, { name, sector });
    }
  for (const a of ranked) {
    if (a.type === "Metal") {
      add("Precious metals", a.value);
      continue;
    }
    const fund = Object.hasOwn(funds, a.id) ? funds[a.id] : null;
    const direct = a.id + " AU";
    const stock = directory.get(direct);
    if (!fund && !stock && !["Share", "Employee Shares"].includes(a.type)) {
      unknown.push(a.id);
      continue;
    }
    const stocks = fund?.stocks || [
      [
        direct,
        stock?.name || a.name || a.id,
        stock?.sector || "Unclassified",
        100,
      ],
    ];
    const divisor = Math.max(
      100,
      stocks.reduce((n, s) => n + s[3], 0),
    );
    const weights = new Map();
    for (const [ticker, name, sector, w] of stocks) {
      const key = aliases.get(ticker) || ticker;
      const amount = (a.value * w) / divisor;
      const item = companies.get(key) || {
        key,
        name: key === "GOOG US" ? "Alphabet" : name,
        value: 0,
        via: new Set(),
      };
      item.value += amount;
      item.via.add(a.id);
      companies.set(key, item);
      add(
        sector === "Unclassified"
          ? directory.get(key)?.sector || sector
          : sector,
        amount,
      );
      weights.set(key, (weights.get(key) || 0) + w / divisor);
    }
    if (fund) baskets.push({ id: a.id, weights });
  }
  const pairs = [];
  for (const [i, a] of baskets.entries())
    for (const b of baskets.slice(i + 1)) {
      const matches = [];
      for (const [key, w] of a.weights)
        if (b.weights.has(key))
          matches.push({
            name: companies.get(key).name,
            value: Math.min(w, b.weights.get(key)),
          });
      pairs.push({
        name: a.id + " / " + b.id,
        value: matches.reduce((n, x) => n + x.value, 0),
        matches: matches.sort(descending),
      });
    }
  const remainder = total - [...sectors.values()].reduce((n, x) => n + x, 0);
  if (remainder > 0.001) add("Unclassified", remainder);
  const gains = ranked
    .filter((a) => Number.isFinite(a.gain))
    .sort((a, b) => b.gain - a.gain);
  return {
    total,
    ranked,
    unknown,
    missing: held.filter((a) => a.value == null),
    pairs: pairs.sort(descending),
    companies: [...companies.values()].sort(descending),
    sectors: [...sectors]
      .map(([name, value]) => ({ name, value }))
      .sort(descending),
    gains,
  };
}

// Use the latest available close at or before each cutoff, allowing for holidays.
function close(series, date, lag) {
  for (let i = lag; i <= lag + 5; i++) {
    const day = new Date(Date.parse(date) - 86400000 * i)
      .toISOString()
      .slice(0, 10);
    if (series[day] > 0) return { day, value: series[day] };
  }
}
export function comparison(points, trades, markets) {
  const portfolio = performance(points, trades);
  if (!portfolio || !markets) return null;
  const [au, us, fx] = markets;
  return [au, us].map((series, i) => {
    function quote(date) {
      const price = close(series, date, i);
      if (!price) return null;
      const currency = i ? close(fx, price.day, 0) : null;
      if (i && !currency) return null;
      return { day: price.day, value: price.value / (currency?.value || 1) };
    }
    const first = quote(points[0].date),
      last = quote(points.at(-1).date);
    if (!first || !last || first.day === last.day) return null;
    return {
      start: first.day,
      end: last.day,
      rate: last.value / first.value - 1,
    };
  });
}

export function holdingRankings(gains) {
  const rates = gains.filter(a => Number.isFinite(a.cost) && a.cost > 0)
    .sort((a, b) => b.gain / b.cost - a.gain / a.cost);
  const count = Math.min(3, Math.floor(rates.length / 2));
  return {
    best: rates.slice(0, Math.min(3, Math.ceil(rates.length / 2))),
    worst: rates.slice().reverse().slice(0, count),
    largestGains: gains.filter(a => a.gain > 0).slice(0, 3),
    largestLosses: gains.filter(a => a.gain < 0).reverse().slice(0, 3),
  };
}
