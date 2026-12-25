import test from "node:test";
import assert from "node:assert/strict";
import { fyYear, rangeFor, prior, monthly, within } from "./app/period.mjs";
import { estimate } from "./app/estimates.mjs";
const today = "2026-12-25";
test("FY runs July through June with future months muted", () => {
  assert.equal(fyYear("2026-06-30"), 2025);
  assert.equal(fyYear("2026-07-01"), 2026);
  const r = rangeFor("2026", today);
  assert.equal(r.to, today);
  const m = monthly(r, [], []);
  assert.equal(m.length, 12);
  assert.equal(m[0].key, "2026-07");
  assert.equal(m[11].key, "2027-06");
  assert.equal(m.filter((x) => x.future).length, 6);
});
test("June distribution paid in July crosses the boundary", () => {
  const data = {
    assets: [{ id: "AA", weights: [], price: 20, units: 10, cost: 10 }],
    trades: [],
  };
  const feed = {
    items: [{ id: "AA", ex: "2026-06-30", rate: 2 }],
    missing: [],
  };
  for (const [yr, expected, paid] of [
    ["2025", 20, false],
    ["2026", 0, true],
  ]) {
    const r = rangeFor(yr, today);
    assert.equal(estimate(data, feed, today, 2026, r).annual, expected);
    assert.equal(within("2026-07-01", r), paid);
  }
});
test("rolling, all available, leap day and invalid ranges", () => {
  assert.equal(prior("2024-02-29"), "2023-02-28");
  assert.equal(rangeFor("rolling", today).from, "2025-12-26");
  assert.equal(rangeFor("all", today, null, "2020-07-01").from, "2020-07-01");
  assert.equal(
    rangeFor("custom", today, { from: today, to: "2026-01-01" }),
    null,
  );
});
