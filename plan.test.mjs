import { test } from "node:test";
import assert from "node:assert/strict";
import {
  allocation,
  fractionalUnits,
  monthAfter,
  preset,
  growth,
} from "./app/plan.mjs";
test("fractional units use the full budget", () => {
  assert.equal(fractionalUnits(103, 25), 4.12);
  assert.equal(fractionalUnits(10, 25), 0.4);
  assert.equal(fractionalUnits(0, 0), 0);
  assert.equal(fractionalUnits(50, 0), null);
  const plan = allocation([], [55, 20, 10, 10, 5], {}, [1500, 700]);
  assert.equal(
    plan.buckets.reduce((n, b) => n + b.flow, 0),
    2200,
  );
});
test("no allocation timing until unknown exposure resolved", () => {
  const row = { id: "ABC", value: 1000, weights: [60, 0, 40] };
  const targets = [60, 20, 0, 20, 0];
  const partial = allocation([row], targets, {}, [100, 100]);
  assert.equal(partial.unknown, 400);
  assert.equal(partial.full, false);
  const result = allocation([row], targets, { ABC: targets }, [100, 100]);
  assert.equal(result.months, 0);
  assert.equal(
    result.buckets.reduce((n, b) => n + b.split, 0),
    200,
  );
  assert.equal(result.buckets[1].after, 0.25);
});
test("growth compounds annual rates with end of month deposits", () => {
  assert.equal(growth(100, 100, 0, 10).points.at(-1), 12100);
  assert.ok(Math.abs(growth(1000, 0, 7, 1).points.at(-1) - 1070) < 1e-8);
  assert.equal(growth(499900, 100, 0, 1).goals[0].month, 1);
});
test("reject invalid target totals", () => {
  assert.equal(preset("#plan=1,1,30,30,30,10,10"), null);
  assert.ok(preset("#plan=1,1,20,20,20,20,20"));
});
test("December start rolls to January", () => {
  const first = monthAfter("2026-12-25", 1);
  assert.equal(first, "2027-01");
});
