import snapshot from "./snapshot.json";
import { sources, parseFund, pricesByDay } from "../../sources.mjs";

// Only public market data is fetched here. Portfolio calculations stay in the browser.
async function retrieve(url) {
  const response = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0" },
    signal: AbortSignal.timeout(5500),
    next: { revalidate: 21600 },
  });
  if (!response.ok) throw Error("Source unavailable");
  return response;
}

export async function GET() {
  const funds = {},
    markets = [],
    fallback = [];
  await Promise.all([
    ...Object.entries(sources).map(async ([id, url]) => {
      try {
        const fund = parseFund(id, await (await retrieve(url)).text());
        if (fund.date < snapshot.funds[id].date) throw Error();
        funds[id] = fund;
      } catch {
        funds[id] = snapshot.funds[id];
        fallback.push(id);
      }
    }),
    ...["^AXJO", "^GSPC", "AUDUSD=X"].map(async (symbol, i) => {
      try {
        const series = pricesByDay(
          await (
            await retrieve(
              "https://query1.finance.yahoo.com/v8/finance/chart/" +
                encodeURIComponent(symbol) +
                "?range=5y&interval=1d",
            )
          ).json(),
        );
        if (
          Object.keys(series).length < 800 ||
          Object.keys(series).at(-1) < Object.keys(snapshot.markets[i]).at(-1)
        )
          throw Error();
        markets[i] = series;
      } catch {
        markets[i] = snapshot.markets[i];
        fallback.push(symbol);
      }
    }),
  ]);
  return Response.json(
    { funds, markets, fallback },
    {
      headers: {
        "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      },
    },
  );
}
