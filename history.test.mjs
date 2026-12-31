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

import { refreshPortfolio } from "./app/history.mjs";
function concurrent(latest, always = false) {
  const writes = [];
  const db = {
    writes,
    from: () => db,
    eq: () => db,
    is: () => db,
    update: ({ payload }) => {
      writes.push(payload);
      return db;
    },
    select: (column) =>
      column === "payload"
        ? db
        : { data: always || writes.length === 1 ? [] : [{ owner: "me" }] },
    maybeSingle: () => ({ data: { payload: latest } }),
  };
  return db;
}
const original = { ...d, revision: "old" };
const latest = {
  ...d,
  revision: "new",
  assets: [{ ...d.assets[0], group: "Core" }],
  lastScheduled: "2027-01-01",
  trades: [
    {
      id: "ABC",
      date: "2025-01-01",
      action: "Buy",
      price: 10,
      units: 1,
      fee: 0,
    },
  ],
};
const quotes = { ABC: { price: 15, source: "Demo" } };
test("manual refresh retries with latest units, group and scheduled metadata", async () => {
  const db = concurrent(latest);
  const { stored, view } = await refreshPortfolio(
    db,
    "me",
    original,
    original,
    quotes,
    false,
  );
  assert.equal(db.writes.length, 2);
  assert.equal(stored.assets[0].group, "Core");
  assert.equal(stored.lastScheduled, latest.lastScheduled);
  assert.deepEqual(stored.trades, latest.trades);
  assert.equal(view.history.at(-1).value, 60);
  assert.equal(view.revision, stored.revision);
});
test("automatic refresh saves only history after conflict", async () => {
  const { stored, view } = await refreshPortfolio(
    concurrent(latest),
    "me",
    original,
    original,
    quotes,
    true,
  );
  assert.equal(stored.assets[0].price, 10);
  assert.equal(view.assets[0].price, 15);
  assert.equal(stored.history.at(-1).value, 60);
});
test("a concurrent price change is retained", async () => {
  const newer = { ...latest, assets: [{ ...latest.assets[0], price: 19 }] };
  const db = concurrent(newer);
  const result = await refreshPortfolio(
    db,
    "me",
    original,
    original,
    quotes,
    false,
  );
  assert.deepEqual(result.view, newer);
  assert.equal(db.writes.length, 1);
});
test("repeated conflicts stop after one retry and load the current portfolio", async () => {
  const db = concurrent(latest, true);
  const result = await refreshPortfolio(
    db,
    "me",
    original,
    original,
    quotes,
    false,
  );
  assert.equal(db.writes.length, 2);
  assert.equal(result.conflict, true);
  assert.deepEqual(result.view, latest);
});

test("Yahoo names replace custom names while automatic refresh preserves saved prices", async () => {
  const q = { ABC: {name:"Example ETF", price:15, source:"Yahoo"} };
  for (const name of ["", "abc", "ABC.AX", "My fund"]) {
    const base = {...original, assets:[{...original.assets[0],name}]};
    const db = {from:()=>db, update:()=>db, eq:()=>db, select:()=>({data:[{}]})};
    for (const auto of [true,false]) {
      const {view,stored} = await refreshPortfolio(db,"me",base,base,q,auto);
      const expected = "Example ETF";
      assert.equal(view.assets[0].name,expected);
      assert.equal(stored.assets[0].name,expected);
      assert.equal(stored.assets[0].price,auto ? 10 : 15);
      assert.equal(base.assets[0].name,name);
    }
  }
});

test("keep typed names when Yahoo supplies no name", async () => {
  const { withName } = await import("./app/history.mjs");
  const asset = { id: "ABC", name: "My fund" };
  for (const quote of [undefined, {}, {name:" "}])
    assert.equal(withName(asset, quote).name, "My fund");
});
