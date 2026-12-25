import { positions, summary } from "./model.mjs";
export const day = (now = new Date()) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Australia/Sydney" }).format(
    now,
  );
export const ranges = ["1D", "1W", "1M", "3M", "6M", "1Y", "All"];
export function windowed(history, range, until = day()) {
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
  const from = range === "All" ? "" : start.toISOString().slice(0, 10);
  return history.filter((h) => h.date >= from && h.date <= until);
}
export function snapshot(d, now = new Date()) {
  const date = day(now);
  const rows = positions({
    ...d,
    trades: d.trades.filter((t) => t.date <= date),
  });
  if (!rows.length || rows.some((a) => a.value == null)) return null;
  const { value, cost, gain } = summary(rows);
  const known = rows.every((r) => !r.units || r.cost != null);
  return { date, value, cost: known ? cost : null, gain: known ? gain : null };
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
    throw Error("Portfolio changed elsewhere. Reload before editing.");
  return payload;
}
export function quoted(d, q) {
  return { ...d, assets: d.assets.map((a) => ({ ...a, ...q[a.id] })) };
}
export function complete(d, q) {
  return positions(d).every((a) => !a.units || q[a.id]?.price > 0);
}
