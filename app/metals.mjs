import postgres from "postgres";

let pool, pending;

export function spotQuotes(json) {
  const time = Date.parse(json?.timestamps?.metal);
  if (json?.status !== "success" || json.currency !== "AUD" || json.unit !== "toz" ||
      !Number.isFinite(time)) return {};
  const source = "Metals.dev spot " + new Date(time).toLocaleString("en-AU", {
    timeZone: "Australia/Sydney", dateStyle: "short", timeStyle: "short",
  }) + " Sydney";
  const quotes = {};
  for (const id of ["GOLD", "SILVER"]) {
    const price = json.metals?.[id.toLowerCase()];
    if (Number.isFinite(price) && price > 0) quotes[id] = { price, source };
  }
  return quotes;
}

// Commit the reservation before contacting the provider. Even failed calls
// consume a window, including across cold starts and concurrent deployments.
export async function cachedMetals(sql, load) {
  const reservation = await sql.begin(async tx => {
    await tx`select pg_advisory_xact_lock(290871, 8)`;
    await tx`create schema if not exists control_money_private`;
    await tx`create table if not exists control_money_private.metal_cache (
      singleton boolean primary key check (singleton),
      attempted timestamptz not null, quotes jsonb not null
    )`;
    const [row] = await tx`select quotes from control_money_private.metal_cache
      where attempted > now() - interval '8 hours'`;
    if (row) return row.quotes;
    await tx`insert into control_money_private.metal_cache values (true, now(), '{}')
      on conflict (singleton) do update set attempted = now(), quotes = '{}'`;
    return null;
  });
  if (reservation) return reservation;
  const quotes = spotQuotes(await load());
  await sql`update control_money_private.metal_cache set quotes = ${sql.json(quotes)} where singleton`;
  return quotes;
}

export async function metals() {
  const { POSTGRES_URL, METALS_API_KEY } = process.env;
  if (!POSTGRES_URL || !METALS_API_KEY) return {};
  pool ??= postgres(POSTGRES_URL, {
    prepare: false, max: 1, idle_timeout: 15, connect_timeout: 4, onnotice() {},
  });
  pending ??= cachedMetals(pool, async () => {
    const params = new URLSearchParams({ currency: "AUD", unit: "toz", api_key: METALS_API_KEY });
    const response = await fetch("https://api.metals.dev/v1/latest?" + params, {
      cache: "no-store", signal: AbortSignal.timeout(6000),
    });
    return response.ok ? response.json() : null;
  }).catch(() => {
    console.warn("Metal quote cache or provider unavailable. Keeping saved prices.");
    return {};
  }).finally(() => { pending = undefined; });
  return pending;
}
