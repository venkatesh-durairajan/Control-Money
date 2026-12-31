import test from "node:test";
import assert from "node:assert/strict";
import { positions, summary } from "./app/model.mjs";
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
