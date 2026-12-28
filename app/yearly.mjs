import { performance } from "./returns.mjs";

const days = (a, b) => (Date.parse(b) - Date.parse(a)) / 86400000;

export function calendarYears(today) {
  const current = Number(today.slice(0, 4));
  return Array.from({ length: Math.max(0, current - 2026) }, (_, i) => 2027 + i);
}

// Use the previous close so January 1 cash flows belong to the new year.
// Never bridge a missing year-end with an unrelated price.
export function yearly(history, trades, today, id = null) {
  const points = history.filter(p => p.date >= "2027-01-01" && p.date <= today)
    .map(p => ({ date: p.date, value: id ? p.prices?.[id] : p.value }))
    .filter(p => Number.isFinite(p.value) && (id ? p.value > 0 : p.value >= 0))
    .sort((a,b) => a.date.localeCompare(b.date));
  let factor = 1, years = 0, previousEnd;
  return calendarYears(today).map(year => {
    const jan = year + "-01-01", dec = year + "-12-31";
    const prior = points.find(p => p.date === (year - 1) + "-12-31");
    const inYear = points.filter(p => p.date >= jan && p.date <= dec);
    const start = prior || inYear[0], end = inYear.at(-1);
    const row = { year, from: start?.date, to: end?.date, rate: null, cagr: null, xirr: null };
    if (!end || start.date === end.date) return row;
    const full = (prior || start.date === jan) && end.date === dec;
    row.partial = (!prior && start.date !== jan) || (today > dec && end.date !== dec);
    const result = performance([start, end], id ? [] : trades, { fullYear: !!full });
    row.rate = result.rate;
    if (!id) row.xirr = result.xirr;
    if (previousEnd && previousEnd !== start.date) factor = null;
    previousEnd = end.date;
    if (row.rate == null || row.rate < -1) factor = null;
    if (factor != null) {
      factor *= 1 + row.rate;
      years += full ? 1 : days(start.date, end.date) / days((year - 1) + "-12-31", dec);
      if (years >= 1) row.cagr = factor ** (1 / years) - 1;
    }
    return row;
  });
}
