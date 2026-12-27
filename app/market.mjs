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
          next: { revalidate: 900 },
        });
        const json = await response.json();
        const meta = json.chart?.result?.[0]?.meta;
        const price = meta?.currency === "AUD" ? meta.regularMarketPrice : null;
        if (Number.isFinite(price) && price > 0)
          quotes[id] = {
            price,
            source: "Yahoo " + new Date(meta.regularMarketTime * 1000)
              .toLocaleDateString("en-AU", { timeZone: "Australia/Sydney" }),
          };
      } catch {}
    }),
  );
  const spots = await combined;
  for (const id of metalIds) if (spots[id]) quotes[id] = spots[id];
  return quotes;
}
