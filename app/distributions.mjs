import { day } from "./history.mjs";
export function events(id, result) {
  if (result?.meta?.currency !== "AUD" || result.meta.symbol !== id + ".AX")
    throw Error();
  return Object.values(result.events?.dividends || {})
    .filter(
      (e) =>
        e.amount > 0 &&
        Number.isFinite(e.amount) &&
        Number.isFinite(e.date) &&
        (!e.currency || e.currency === "AUD"),
    )
    .map((e) => ({ id, ex: day(new Date(e.date * 1000)), rate: e.amount }));
}
export async function distributions(ids) {
  const missing = [],
    items = [],
    short = [];
  await Promise.all(
    ids.map(async (id) => {
      try {
        const load = async (years) => {
          const res = await fetch(
            "https://query1.finance.yahoo.com/v8/finance/chart/" +
              id +
              ".AX?interval=1d&range=" +
              years +
              "y&events=div",
            { signal: AbortSignal.timeout(7000), next: { revalidate: 86400 } },
          );
          if (!res.ok) throw Error();
          return events(id, (await res.json()).chart.result[0]);
        };
        try {
          items.push(...(await load(5)));
        } catch {
          items.push(...(await load(1)));
          short.push(id);
        }
      } catch {
        missing.push(id);
      }
    }),
  );
  return {
    missing,
    short,
    items: items.sort((a, b) => b.ex.localeCompare(a.ex)),
  };
}
