import test from "node:test";
import assert from "node:assert/strict";
import { holdingRemoval, positions, summary } from "./app/model.mjs";
const a = { id: "TEST", units: 5, cost: 30, price: 10, weights: [50] };
const trade = {
  date: "2026-01-01",
  units: 1,
  action: "Buy",
  fee: 1,
  id: "TEST",
  price: 11,
};
test("missing cost does not inflate gains and missing quote stays unknown", () => {
  const r = positions({
    assets: [a, { ...a, id: "B", cost: null }, { ...a, id: "C", price: null }],
    trades: [],
  });
  assert.equal(r[2].value, null);
  const s = summary(r);
  assert.deepEqual(
    [s.value, s.gain, s.cost, s.mix.at(-1).value],
    [100, 20, 30, 50],
  );
});
test("brokerage, average cost, full exit and overselling", () => {
  const run = (units) =>
    positions({
      assets: [a],
      trades: [trade, { ...trade, units, action: "Sell" }],
    })[0];
  assert.equal(run(3).cost, 21);
  assert.equal(run(6).value, 0);
  assert.throws(() => run(7));
});
test("explicit zero is a known opening cost", async () => {
  const { workbook } = await import("./app/model.mjs");
  const d = await workbook(null, async (_, { sheet }) =>
    sheet === "Holdings"
      ? [[], [], [], [], ["TEST", "Demo", "ETF", 50, 5, 0, 0, 5, 10, 0]]
      : [],
  );
  assert.equal(positions(d)[0].gain, 50);
});
test("blank workbook cost stays unknown", async () => {
  const { workbook } = await import("./app/model.mjs");
  const d = await workbook(null, async (_, { sheet }) =>
    sheet === "Holdings" ? [[], [], [], [], ["TEST","Demo","ETF",50,5,0,0,5,10,null]] : []
  );
  assert.equal(positions(d)[0].gain, null);
});

test("undo a new purchase without changing other holdings, trades or prior history", () => {
  const data = {
    assets: [a, { ...a, id: "VAS", units: 0, cost: 0 }],
    trades: [trade, { ...trade, id: "VAS", units: 10, price: 100 }],
    plan: { mix: { VAS: [0], TEST: [50] } }, history: [{ date: "2026-01-01" }],
  };
  const { next, buy } = holdingRemoval(data, "VAS");
  assert.equal(buy.units, 10);
  assert.deepEqual(next.trades, [trade]);
  assert.deepEqual(next.assets, [a]);
  assert.deepEqual(next.history, data.history);
  assert.deepEqual(next.plan.mix, { TEST: [50] });
  assert.equal(positions(next)[0].units, 6);
  assert.equal(data.trades.length, 2);
  assert.deepEqual(data.plan.mix.VAS, [0]);
});

test("protect linked history while allowing a standalone holding to be removed", () => {
  const data = { assets: [{ ...a, units: 0 }], trades: [] };
  assert.deepEqual(holdingRemoval(data, a.id).next.assets, []);
  for (const extra of [
    { trades: [trade, trade] }, { trades: [{ ...trade, action: "Sell" }] },
    { trades: [{ ...trade, action: "DRP" }] }, { upcoming: [{ id: a.id }] },
    { assets: [a], trades: [trade] },
  ]) assert.ok(holdingRemoval({ ...data, ...extra }, a.id).blocked);
});
