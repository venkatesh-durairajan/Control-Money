import test from "node:test";
import assert from "node:assert/strict";
import { comparableHistory, dailyReturn, openingCagr } from "./app/dashboard.mjs";

test("daily gain removes buys and requires consecutive Sydney snapshots", () => {
  const date = "2027-01-01";
  const points = [{date: "2026-12-31", value: 100}, {date, value: 160}];
  const result = dailyReturn(points, [{date, action:"Buy", units:1, price:49, fee:1}], date);
  assert.equal(result.gain, 10);
  assert.equal(result.rate, 0.1);
  assert.equal(dailyReturn(points, [], "2027-01-02"), null);
  assert.equal(dailyReturn(points.slice(1), [], date), null);
});

test("opening CAGR uses the original units and requires a full year", () => {
  const a = {purchaseDate:"2025-01-01", units:10, cost:100, price:12.1};
  const today = "2027-01-01";
  assert.ok(Math.abs(openingCagr(a,today)-0.1)<1e-9);
  for (const patch of [{cost:0},{price:null},{purchaseDate:""},{purchaseDate:"2026-12-31"},{purchaseDate:"2028-01-01"}])
    assert.equal(openingCagr({...a,...patch},today), null);
});

test("excluded snapshots explain cost mismatches without modifying saved history", () => {
  const assets = [{id:"IVV", units:10, cost:100, price:12, weights:[100]}];
  const history = [85,100,null,100.004].map((cost,i) => ({date:"2027-01-0"+(i+1), cost}));
  const original = structuredClone(history);
  const result = comparableHistory({assets, trades:[], history});
  assert.deepEqual(result.history, history.slice(1));
  assert.deepEqual(result.missing, ["2027-01-01"]);
  assert.deepEqual(history, original);
});

import { record } from "./app/history.mjs";
test("Sydney baseline and corrected units use saved quotes without overwriting originals", () => {
  const asset = {id:"IVV", units:10, cost:100, price:12, weights:[100]};
  const old = record({assets:[asset], trades:[]},new Date("2026-12-31T12:59Z"));
  const data = record(old,new Date("2026-12-31T13:00Z"));
  const original = structuredClone(data.history);
  const assets = [{...asset, units:11, cost:105, price:99}];
  const {history} = comparableHistory({...data, assets});
  assert.deepEqual(history,[{date:"2027-01-01",value:132,cost:105,gain:27,prices:{IVV:12}}]);
  assert.deepEqual(data.history,original);
  assets.push({...asset,id:"IOZ"});
  assert.deepEqual(comparableHistory({...data, assets}),{history:[],missing:["2027-01-01"]});
});
