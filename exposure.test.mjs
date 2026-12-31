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

import { includeFrontier, regionalReview, breakdown } from "./app/exposure.mjs";
test("dated review updates five ETF splits once and preserves unrelated portfolio data", () => {
  const assets = "ASIA SEMI DTCR WIRE URNM NDQ EXUS".split(" ").map(id => ({id, units: 2, autoRegions: true}));
  const plan = {monthly: [1500,500], mix: {NDQ:[97.27,2.12,0,0.61,0]}};
  const original = {assets, plan, trades: [], history: []};
  const {changes, updated} = regionalReview(original);
  assert.deepEqual(Object.keys(changes), ["ASIA","SEMI","DTCR","WIRE","URNM"]);
  for (const a of updated.assets.slice(0,5)) {
    assert.equal(a.autoRegions, false);
    assert.equal(breakdown(a, updated.plan.mix)[5].toFixed(2), a.id === "URNM" ? "16.56" : "0.00");
  }
  assert.deepEqual(updated.assets.slice(5), assets.slice(5));
  assert.deepEqual(updated.plan.mix.NDQ,plan.mix.NDQ);
  assert.deepEqual(updated.plan.monthly,[1500,500]);
  assert.deepEqual(regionalReview(updated).changes,{});
  assert.deepEqual(regionalReview({...original,assets:[]}).changes,{});
  assert.equal(original.assets[0].autoRegions,true);
});

test("merge the previous URNM review once without changing targets or custom weights", () => {
  const original = {plan:{targets:[55,20,10,10,5],mix:{URNM:[14.77,42.55,11.9,2.34,0]}}};
  const next = includeFrontier(original);
  assert.equal(next.plan.mix.URNM[3],14.22);
  assert.equal(next.plan.targets,original.plan.targets);
  assert.equal(original.plan.mix.URNM[3],2.34);
  next.plan.mix.URNM[3] = 2.34;
  assert.equal(includeFrontier(next),next);
  original.plan.mix.URNM[3] = 5;
  assert.equal(includeFrontier(original).plan.mix.URNM[3],5);
});
