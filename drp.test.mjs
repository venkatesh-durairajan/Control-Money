import test from "node:test";
import assert from "node:assert/strict";
import { positions } from "./app/model.mjs";
import { events } from "./app/distributions.mjs";
const asset = { id: "TEST", units: 10, price: 7, cost: 40, weights: [] };
const t = {
  action: "DRP",
  id: "TEST",
  date: "2025-03-10",
  ex: "2025-03-01",
  units: 2,
  amount: 12,
  price: 5,
  credit: 1,
  balance: 2,
  fee: 0,
};
const run = (...trades) => positions({ assets: [asset], trades })[0];
test("DRP adds actual issue cost, ignores credits and rejects duplicate statements", () => {
  assert.equal(run(t).cost, 50);
  assert.equal(run(t).units, 12);
  assert.throws(() => run(t, t));
});
test("existing and zero-unit allocations do not increase holdings", () => {
  assert.equal(run({ ...t, included: true }).units, 10);
  assert.equal(run({ ...t, units: 0, price: 0 }).cost, 40);
});
test("AUD ex-date in Sydney", () => {
  const data = {
    meta: { currency: "AUD", symbol: "TEST.AX" },
    events: {
      dividends: {
        one: { date: Date.parse("2025-02-28T23:00Z") / 1000, amount: 1 },
      },
    },
  };
  assert.equal(events("TEST", data)[0].ex, t.ex);
});
