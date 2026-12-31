import { day } from "./history.mjs";
import { metals } from "./metals.mjs";

export async function prices(ids) {
  const quotes = {};
  const metalIds = ids.filter(id => id === "GOLD" || id === "SILVER");
  const combined = metalIds.length ? metals() : null;
  await Promise.all(
    ids.filter(id => !metalIds.includes(id)).map(async id => {
      try {
        const url = "https://query1.finance.yahoo.com/v8/finance/chart/" +
          id + ".AX?interval=1d&range=5d";
        const response = await fetch(url, {
          signal: AbortSignal.timeout(6000),
          cache: "no-store",
        });
        if (!response.ok) return;
        const quote = yahooQuote(await response.json(), id);
        if (quote) quotes[id] = quote;
      } catch {}
    }),
  );
  const spots = await combined;
  for (const id of metalIds) if (spots[id]) quotes[id] = spots[id];
  return quotes;
}

export function yahooQuote(json, id) {
  const chart = json.chart?.result?.[0];
  const meta = chart?.meta;
  if (meta?.currency !== "AUD" || meta.symbol !== id + ".AX" ||
      !Number.isFinite(meta.regularMarketPrice) || meta.regularMarketPrice <= 0 ||
      !Number.isFinite(meta.regularMarketTime)) return null;
  const time = new Date(meta.regularMarketTime * 1000);
  const session = day(time);
  const source = "Yahoo " + time.toLocaleString("en-AU", {
    timeZone: "Australia/Sydney", dateStyle: "short", timeStyle: "short",
  }) + " Sydney";
  const result = { price: meta.regularMarketPrice, source, session };
  const name = [meta.longName, meta.shortName].find(n =>
    typeof n === "string" && n.trim() && ![id, meta.symbol].includes(n.trim().toUpperCase())
  );
  if (name) result.name = name.trim();
  // chartPreviousClose precedes the entire five-day range. Skip duplicate
  // intraday bars and use the previous session's unadjusted daily close.
  const closes = chart.indicators?.quote?.[0]?.close ?? [];
  for (let i = (chart.timestamp?.length ?? 0) - 1; i >= 0; i--) {
    if (!Number.isFinite(chart.timestamp[i])) continue;
    const date = day(new Date(chart.timestamp[i] * 1000));
    if (date >= session) continue;
    if (Number.isFinite(closes[i]) && closes[i] > 0) {
      result.close = Number(closes[i].toFixed(4));
      result.closeDate = date;
    }
    break;
  }
  return result;
}
