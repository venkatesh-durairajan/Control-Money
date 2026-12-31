export const sources = {
  IVV: "https://www.ishares.com/us/products/239726/ishares-core-s-p-500-etf/latest-holdings.csv",
  IOZ: "https://www.blackrock.com/au/products/251852/ishares-core-s-p-asx-200-etf/1478358644060.ajax?fileType=csv&fileName=IOZ_holdings&dataType=fund",
  ...Object.fromEntries(
    ["NDQ", "ASIA", "EXUS", "BEMG"].map((id) => [
      id,
      "https://www.betashares.com.au/files/csv/" +
        id +
        "_Portfolio_Holdings.csv",
    ]),
  ),
};

export function fields(line) {
  return line
    .split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/)
    .map((x) => x.trim().replace(/^"|"$/g, "").replaceAll('""', '"'));
}

export function parseFund(id, text) {
  const lines = text.trim().split(/\r?\n/);
  const stamp = lines.find((x) => /^(Date|Fund Holdings as of),/.test(x));
  const date = new Date(fields(stamp)[1] + " UTC");
  const header = lines.findIndex((x) => x.startsWith("Ticker,Name,"));
  if (header < 0 || !Number.isFinite(+date)) throw Error("Invalid issuer data");
  const keys = fields(lines[header]);
  const stocks = [];
  let total = 0;
  for (const line of lines.slice(header + 1)) {
    const values = fields(line);
    const get = (key) => values[keys.indexOf(key)];
    if (!["Equity", "Equities"].includes(get("Asset Class"))) continue;
    const weight = Number(get("Market Weight") ?? get("Weight (%)"));
    if (!(weight > 0)) continue;
    let key = get("Ticker");
    if (id === "IVV") key += " US";
    if (id === "IOZ") key += " AU";
    key = key.replace(/ U[WNQ]$/, " US");
    const sector = get("Sector") || "Unclassified";
    stocks.push([
      key,
      get("Name"),
      sector
        .replace(/^Communication$/, "Communication Services")
        .replace(/^Healthcare$/, "Health Care"),
      weight,
    ]);
    total += weight;
  }
  if (total < 80 || total > 101)
    throw Error("Check equity weights for " + id + " " + total);
  return { date: date.toISOString().slice(0, 10), stocks };
}

export function pricesByDay(json) {
  const r = json.chart.result[0];
  const format = new Intl.DateTimeFormat("sv-SE", {
    timeZone: r.meta.exchangeTimezoneName,
  });
  const prices = {};
  r.timestamp.forEach((t, i) => {
    const close = r.indicators.quote[0].close[i];
    if (close > 0) prices[format.format(new Date(t * 1000))] = close;
  });
  return prices;
}
