const iso = (d) => d.toISOString().slice(0, 10);
export const firstYear = 2027;
export function prior(date) {
  const d = new Date(date);
  d.setUTCFullYear(d.getUTCFullYear() - 1);
  if (date.endsWith("02-29")) d.setUTCDate(0);
  return iso(d);
}
export function rangeFor(year, today) {
  if (
    !Number.isInteger(+year) ||
    +year < firstYear ||
    +year > +today.slice(0, 4)
  )
    return null;
  const end = year + "-12-31";
  return {
    from: year + "-01-01",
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

export function reportPeriod(today, financial = false, selected) {
  const active =
    +today.slice(0, 4) - (financial && today.slice(5, 7) < "07" ? 1 : 0);
  const earliest = financial ? firstYear - 1 : firstYear;
  const latest = Math.max(earliest, active);
  const years = Array.from(
    { length: latest - earliest + 1 },
    (_, i) => latest - i,
  );
  const year = years.includes(selected) ? selected : latest;
  const from = year + (financial ? "-07-01" : "-01-01");
  const end = financial ? year + 1 + "-06-30" : year + "-12-31";
  const period = financial
    ? "July " + year + " – June " + (year + 1)
    : "January " + year + " – December " + year;
  const to = today < from ? null : today < end ? today : end;
  return {
    years,
    year,
    from,
    to,
    period,
    status: !to
      ? "Starts " + from
      : to < end
        ? "Year to date through " + to
        : "Full year",
  };
}
