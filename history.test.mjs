import test from "node:test";
import assert from "node:assert/strict";
import { record, day, windowed, complete, persist } from "./app/history.mjs";
const d = {
  assets: [{ id: "ABC", units: 3, price: 10, cost: 0, weights: [] }],
  trades: [],
};
const date = new Date("2026-01-01T12:59Z");
test("Sydney midnight, daily replacement and zero-cost shares", () => {
  const a = record(d, date);
  assert.equal(a.history[0].gain, 30);
  assert.equal(record(a, date).history.length, 1);
  const b = record(a, new Date("2026-01-01T13:00Z"));
  assert.deepEqual(
    b.history.map((h) => h.date),
    ["2026-01-01", "2026-01-02"],
  );
  assert.equal(day(new Date("2026-07-01T13:59Z")), "2026-07-01");
});
test("no fabricated zero for missing price or cost", () => {
  assert.equal(complete(d, {}), false);
  const withAsset = (a) =>
    record({ ...d, assets: [{ ...d.assets[0], ...a }] }, date).history;
  assert.equal(withAsset({ price: null }), undefined);
  assert.equal(withAsset({ cost: null })[0].gain, null);
});
test("trade affects following day and not previous snapshot", () => {
  const a = record(d, date);
  const b = record(
    {
      ...a,
      trades: [
        {
          date: "2026-01-02",
          action: "Buy",
          units: 1,
          id: "ABC",
          price: 10,
          fee: 1,
        },
      ],
    },
    new Date("2026-01-02"),
  );
  assert.deepEqual(
    b.history.map((h) => [h.value, h.gain]),
    [
      [30, 30],
      [40, 29],
    ],
  );
});
test("calendar month clamps at leap day and skips gaps", () => {
  const h = ["2024-02-28", "2024-02-29", "2024-03-31"].map((date) => ({
    date,
  }));
  assert.deepEqual(windowed(h, "1M", "2024-03-31"), h.slice(1));
  assert.equal(windowed(h, "1D", "2024-03-31").length, 1);
});
test("a stale revision cannot overwrite a later save", async () => {
  const query = {
    from: () => query,
    update: () => query,
    eq: () => query,
    select: () => ({ data: [] }),
  };
  await assert.rejects(
    persist(query, "owner", { revision: "old" }, d),
    /elsewhere/,
  );
});
