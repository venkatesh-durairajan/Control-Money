import test from "node:test";
import assert from "node:assert/strict";
import { positions, summary } from "./app/model.mjs";
import { tracked } from "./app/exposure.mjs";
import { allocation } from "./app/plan.mjs";

const assets = [
  { id: "IVV", units: 3, price: 20, weights: [] },
  { id: "BEMG", units: 0, price: 20, weights: [] },
];
const buy = { id: "BEMG", action: "Buy", date: "2026-01-05", units: 1, price: 20, fee: 0 };

test("BEMG stays tracked through purchase, reinvestment and full sale", () => {
  const trades = [];
  function check(units) {
    const rows = positions({ assets, trades });
    assert.deepEqual(tracked(rows).watch, units ? [] : ["BEMG"]);
    assert.equal(summary(rows).value, 60 + 20 * units);
    assert.equal(summary(rows).mix[3].value, 20 * units);
  }
  check(0);
  trades.push(buy);
  check(1);
  trades.push({ ...buy, action: "DRP", date: "2026-04-10", ex: "2026-04-01", amount: 20, credit: 0, balance: 0 });
  check(2);
  trades.push({ ...buy, action: "Sell", date: "2026-05-01", units: 2 });
  check(0);
});

test("planner matches dashboard after an edited fund split", () => {
  const rows = positions({ assets, trades: [buy] });
  const mix = { BEMG: [0, 10, 0, 90, 0] };
  const plan = allocation(rows, [55, 20, 10, 10, 5], mix, [0, 0]);
  const values = summary(rows, mix).mix.map(m => m.value);
  assert.deepEqual(values, [60, 2, 0, 18, 0, 0]);
  assert.deepEqual(plan.buckets.map(b => b.now), values.slice(0, 5));
});

test("BEMG regional split contributes only the value of owned units", () => {
  for (const units of [0, 2.5]) {
    const rows = positions({
      assets: [{ id: "BEMG", units, price: 40, cost: 0, weights: [] }],
      trades: [],
    });
    const { mix } = summary(rows, { BEMG: [0, 0, 0, 100, 0] });
    assert.equal(mix[3].value, units * 40);
  }
});
