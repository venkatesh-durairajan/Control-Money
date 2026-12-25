const iso = (d) => d.toISOString().slice(0, 10);
export const fyYear = (d) =>
  Number(d.slice(0, 4)) - (d.slice(5, 7) < "07" ? 1 : 0);
export const fyLabel = (y) => "FY " + y + "–" + String(Number(y) + 1).slice(-2);
export function prior(date) {
  const d = new Date(date);
  d.setUTCFullYear(d.getUTCFullYear() - 1);
  if (date.endsWith("02-29")) d.setUTCDate(0);
  return iso(d);
}
export function rangeFor(mode, today, custom, earliest) {
  if (mode === "custom") {
    const { from, to } = custom;
    if (!from || !to || from > to || to > today || from < "1900-01-01")
      return null;
    return { from, to };
  }
  if (mode === "all") return { from: earliest || today, to: today };
  if (mode === "rolling")
    return {
      from: iso(new Date(Date.parse(prior(today)) + 86400000)),
      to: today,
    };
  const end = Number(mode) + 1 + "-06-30";
  return {
    from: mode + "-07-01",
    to: end < today ? end : today,
    chartEnd: end,
  };
}
export const within = (d, r) => d >= r.from && d <= r.to;
export function monthly(range, items, ledger) {
  const rows = [];
  const d = new Date(range.from.slice(0, 7) + "-01");
  while (iso(d) <= (range.chartEnd || range.to)) {
    const key = iso(d).slice(0, 7);
    const total = (list, field) =>
      list
        .filter((e) => e[field].startsWith(key))
        .reduce((s, e) => s + e.amount, 0);
    rows.push({
      key,
      future: key > range.to.slice(0, 7),
      estimate: total(items, "ex"),
      actual: total(ledger, "date"),
    });
    d.setUTCMonth(d.getUTCMonth() + 1);
  }
  return rows;
}
