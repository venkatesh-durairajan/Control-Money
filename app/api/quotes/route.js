export async function GET(req) {
  const ids = [
    ...new Set((new URL(req.url).searchParams.get("ids") || "").split(",")),
  ]
    .filter((x) => /^[A-Z0-9-]{1,14}$/.test(x))
    .slice(0, 30);
  const quotes = {};
  await Promise.all(
    ids.map(async (id) => {
      try {
        const metal = ["GOLD", "SILVER"].includes(id);
        if (metal && !process.env.METALS_API_KEY) return;
        const url = metal
          ? "https://api.metals.dev/v1/metal/spot?metal=" +
            id.toLowerCase() +
            "&currency=AUD&api_key=" +
            encodeURIComponent(process.env.METALS_API_KEY)
          : "https://query1.finance.yahoo.com/v8/finance/chart/" +
            id +
            ".AX?interval=1d&range=5d";
        const json = await (
          await fetch(url, {
            signal: AbortSignal.timeout(6000),
            next: { revalidate: metal ? 86400 : 900 },
          })
        ).json();
        const meta = json.chart?.result?.[0]?.meta;
        const price = metal
          ? json.rate?.bid
          : meta?.currency === "AUD"
            ? meta.regularMarketPrice
            : null;
        if (Number.isFinite(price) && price > 0)
          quotes[id] = {
            price,
            source: metal
              ? "Metals.dev " + (json.timestamp || "")
              : "Yahoo " +
                new Date(meta.regularMarketTime * 1000).toLocaleDateString(
                  "en-AU",
                ),
          };
      } catch {}
    }),
  );
  return Response.json(quotes);
}
