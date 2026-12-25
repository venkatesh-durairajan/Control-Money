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
test("ex-date purchases excluded on the day and FY starts in July", () => {
  const s = estimate(data, feed, "2026-12-01", 2026);
  assert.deepEqual([s.annual, s.fy, s.yield], [18, 13, 0.3]);
  assert.equal(
    estimate(data, { ...feed, missing: ["ABC"] }, "2026-12-01", 2026),
    null,
  );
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
