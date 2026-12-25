import test from "node:test";
import assert from "node:assert/strict";
import { rangeFor, prior, monthly, within } from "./app/period.mjs";
import { estimate } from "./app/estimates.mjs";
const today = "2028-06-30";
test("January through December with future months muted", () => {
  const r = rangeFor("2028", today);
  assert.equal(r.to, today);
  const m = monthly(r, [], []);
  assert.equal(m.length, 12);
  assert.equal(m[0].key, "2028-01");
  assert.equal(m[11].key, "2028-12");
  assert.equal(m.filter((x) => x.future).length, 6);
});
test("December distribution paid in January crosses the boundary", () => {
  const data = {
    assets: [{ id: "AA", weights: [], price: 20, units: 10, cost: 10 }],
    trades: [],
  };
  const feed = {
    items: [{ id: "AA", ex: "2027-12-31", rate: 2 }],
    missing: [],
  };
  for (const [yr, expected, paid] of [
    ["2027", 20, false],
    ["2028", 0, true],
  ]) {
    const r = rangeFor(yr, today);
    assert.equal(estimate(data, feed, today, 2028, r).annual, expected);
    assert.equal(within("2028-01-01", r), paid);
  }
});
test("no dividend history before 2027 or future years", () => {
  assert.equal(prior("2028-02-29"), "2027-02-28");
  assert.equal(rangeFor("2026", today), null);
  assert.equal(rangeFor("2027", "2026-12-31"), null);
  const r = rangeFor("2027", "2027-01-01");
  assert.equal(within("2026-12-31", r), false);
  assert.equal(within("2027-01-01", r), true);
});

import { reportPeriod } from "./app/period.mjs";
test("annual reports start in January 2027 and cap data at today", () => {
  assert.equal(reportPeriod("2026-12-31").to, null);
  const r = reportPeriod("2027-06-30");
  assert.equal(r.period, "January 2027 – December 2027");
  assert.equal(r.from, "2027-01-01");
  assert.equal(r.to, "2027-06-30");
  const past = reportPeriod("2028-01-01", false, 2027);
  assert.deepEqual(past.years, [2028, 2027]);
  assert.equal(past.to, "2027-12-31");
  assert.equal(reportPeriod("2028-01-01", true).from, "2027-07-01");
});
test("Australian tax year includes July 2026 and changes on 1 July", () => {
  const first = reportPeriod("2026-12-25", true);
  assert.equal(first.from, "2026-07-01");
  assert.equal(first.to, "2026-12-25");
  assert.equal(reportPeriod("2027-06-30", true).year, 2026);
  const next = reportPeriod("2027-07-01", true);
  assert.deepEqual(next.years, [2027, 2026]);
  assert.equal(next.from, "2027-07-01");
  assert.equal(reportPeriod("2027-07-01", true, 2026).to, "2027-06-30");
  assert.deepEqual(reportPeriod("2027-07-01").years, [2027]);
});
