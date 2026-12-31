import { positions, summary } from "./model.mjs";
export const day = (now = new Date()) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Australia/Sydney" }).format(
    now,
  );
export const ranges = ["1D", "1W", "1M", "3M", "6M", "1Y", "All"];
export function rangeStart(range, until) {
  const start = new Date(until);
  if (range.endsWith("M") || range === "1Y") {
    const d = start.getUTCDate();
    start.setUTCDate(1);
    start.setUTCMonth(
      start.getUTCMonth() - (range === "1Y" ? 12 : parseInt(range)),
    );
    const last = new Date(start);
    last.setUTCMonth(last.getUTCMonth() + 1, 0);
    start.setUTCDate(Math.min(last.getUTCDate(), d));
  } else start.setUTCDate(start.getUTCDate() - (range === "1D" ? 1 : 7));
  return range === "All" ? "" : start.toISOString().slice(0, 10);
}
export function windowed(history, range, until = day()) {
  const from = rangeStart(range, until);
  return history.filter((h) => h.date >= from && h.date <= until);
}
function snapshot(d, now = new Date()) {
  const date = day(now);
  const rows = positions({
    ...d,
    trades: d.trades.filter((t) => t.date <= date),
  });
  if (!rows.length || rows.some((a) => a.value == null)) return null;
  const { value, cost, gain } = summary(rows);
  const known = rows.every((r) => !r.units || r.cost != null);
  const prices = Object.fromEntries(rows.filter(r => r.units).map(r => [r.id, r.price]));
  return { date, value, prices, cost: known ? cost : null, gain: known ? gain : null };
}
export function record(d, now = new Date()) {
  const point = snapshot(d, now);
  if (!point) return d;
  const history = (d.history || []).filter((h) => h.date !== point.date);
  return {
    ...d,
    history: [...history, point].sort((a, b) => a.date.localeCompare(b.date)),
  };
}
class RevisionConflict extends Error {}
// Reject stale writes from a second tab or a scheduled job.
export async function persist(db, owner, previous, next) {
  const payload = { ...next, revision: crypto.randomUUID() };
  const table = db.from("portfolios");
  let query;
  if (previous === null) query = table.insert({ owner, payload });
  else {
    query = table.update({ payload }).eq("owner", owner);
    query = previous.revision
      ? query.eq("payload->>revision", previous.revision)
      : query.is("payload->>revision", null);
  }
  const { error, data } = await query.select("owner");
  if (error) throw error;
  if (!data?.length)
    throw new RevisionConflict(
      "Portfolio changed elsewhere. Reload before editing.",
    );
  return payload;
}
export function needsName(asset) {
  const name = String(asset.name ?? "").trim().toUpperCase();
  return !name || name === asset.id || name === asset.id + ".AX";
}

export function withName(asset, quote) {
  return quote?.name && needsName(asset) ? { ...asset, name: quote.name } : asset;
}

export function quoted(d, q) {
  return { ...d, assets: d.assets.map(a => {
    const quote = q[a.id];
    if (!quote) return a;
    return { ...withName(a, quote), price: quote.price, source: quote.source };
  }) };
}
export function complete(d, q) {
  return positions(d).every((a) => !a.units || q[a.id]?.price > 0);
}

// Retry only price refreshes. User edits still require an exact revision match.
export async function refreshPortfolio(
  db,
  owner,
  base,
  displayed,
  quotes,
  auto,
) {
  const original = new Map(base.assets.map((a) => [a.id, a]));
  let current = base;
  for (let attempt = 0; ; attempt++) {
    const source = attempt ? current : displayed;
    const usable = Object.create(null);
    const missed = [];
    for (const asset of source.assets) {
      const old = original.get(asset.id);
      const quote = quotes[asset.id];
      if (
        !old ||
        !quote?.price ||
        (attempt &&
          (asset.price !== old.price ||
            asset.source !== old.source ||
            asset.type !== old.type))
      ) {
        missed.push(asset.id);
      } else {
        usable[asset.id] = quote;
      }
    }
    const updated = quoted(source, usable);
    const next = complete(source, usable) ? record(updated) : updated;
    const write = auto ? {
      ...current,
      assets: current.assets.map(a => withName(a, usable[a.id])),
      history: next.history,
    } : next;
    if ((auto || attempt) && JSON.stringify(write) === JSON.stringify(current))
      return { stored: current, view: next, missed };
    try {
      const stored = await persist(db, owner, current, write);
      return { stored, view: { ...next, revision: stored.revision }, missed };
    } catch (error) {
      if (!(error instanceof RevisionConflict)) throw error;
      const result = await db
        .from("portfolios")
        .select("payload")
        .eq("owner", owner)
        .maybeSingle();
      if (result.error) throw result.error;
      current = result.data?.payload;
      if (!current) throw error;
      positions(current);
      if (attempt) return { stored: current, view: current, conflict: true };
    }
  }
}
