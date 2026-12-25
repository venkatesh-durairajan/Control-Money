import { test } from "node:test";
import assert from "node:assert/strict";
import { estimate } from "./app/estimates.mjs";
import { parseStatement } from "./app/statement.mjs";
const data = {
  assets: [{ id: "ABC", units: 5, price: 10, cost: 30, weights: [] }],
  trades: [
    {
      id: "ABC",
      units: 3,
      action: "Buy",
      date: "2026-07-01",
      price: 10,
      fee: 0,
    },
  ],
};
const feed = {
  missing: [],
  items: ["2026-06-01", "2026-07-01", "2026-07-02", "2027-01-01"].map((ex) => ({
    id: "ABC",
    rate: 1,
    ex,
  })),
};
test("estimates use units before the ex-date and exclude future payments", () => {
  const range = { from: "2026-01-01", to: "2026-12-01" };
  const s = estimate(data, feed, range);
  assert.deepEqual([s.annual, s.yield], [18, 0.3]);
  assert.equal(
    estimate(data, feed, { ...range, from: "2026-07-01" }).annual,
    13,
  );
  assert.equal(estimate(data, { ...feed, missing: ["ABC"] }, range), null);
});
test("ambiguous and invalid statement fields remain blank", () => {
  assert.deepEqual(
    parseStatement(
      [
        "Dividend: $3",
        "Dividend: $4",
        "Payment date: 31/02/2026",
        "DRP price: $1,200.35",
        "ASX Code: OTHER",
      ],
      ["ABC"],
    ),
    { price: 1200.35 },
  );
});
