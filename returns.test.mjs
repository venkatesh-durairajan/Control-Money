import test from "node:test";
import assert from "node:assert/strict";
import { performance, disposals, taxEstimate } from "./app/returns.mjs";
const points = [
  { date: "2027-01-01", value: 100 },
  { date: "2028-01-01", value: 160 },
];
const buy = {
  action: "Buy",
  date: "2028-01-01",
  id: "ETF",
  units: 2,
  price: 24,
  fee: 2,
};
test("end contribution leaves ten percent annual return", () => {
  const r = performance(points, [buy]);
  assert.equal(r.gain, 10);
  assert.equal(r.rate, 0.1);
  assert.ok(Math.abs(r.xirr - 0.1) < 1e-9);
});
test("sale proceeds and DRP are not double counted", () => {
  const r = performance(points, [
    { ...buy, action: "Sell" },
    { ...buy, action: "DRP", amount: 6 },
  ]);
  assert.equal(r.income, 6);
  assert.equal(r.gain, 106);
  assert.equal(performance(points.slice(1), []), null);
});
test("FIFO allocates brokerage, respects anniversary and missing opening dates", () => {
  const data = {
    assets: [{ id: "ETF", units: 0 }],
    trades: [buy, { ...buy, date: "2029-01-02", action: "Sell", price: 36 }],
  };
  assert.equal(taxEstimate(disposals(data)), 10);
  data.trades[1].date = "2029-01-01";
  assert.equal(taxEstimate(disposals(data)), 20);
  data.assets[0].units = 1;
  assert.equal(taxEstimate(disposals(data)), null);
});
