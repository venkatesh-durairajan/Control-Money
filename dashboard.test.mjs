import test from "node:test";
import assert from "node:assert/strict";
import { dailySummary, comparableHistory, dailyHoldings, dailyReturn, openingCagr } from "./app/dashboard.mjs";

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

test("daily holdings reconcile fractional buys, full sales, metals and DRP", () => {
  const today = "2027-01-02";
  const assets = ["IVV","CBA","GOLD","EXUS","BEMG"].map(id => ({
    id, units: ["EXUS","BEMG"].includes(id) ? 0 : 1, cost:0, price:999, weights:[100],
  }));
  const trades = [
    {date:today,id:"EXUS",action:"Buy",units:0.5,price:20,fee:1},
    {date:today,id:"CBA",action:"Sell",units:1,price:15,fee:1},
    {date:today,id:"IVV",action:"DRP",units:1,price:10,fee:0,ex:"2027-01-01",amount:10,credit:0,balance:0},
  ];
  const history = [
    {date:"2027-01-01",value:120,prices:{IVV:10,CBA:10,GOLD:100}},
    {date:today,value:124,prices:{IVV:11,GOLD:90,EXUS:24}},
  ];
  const changes = dailyHoldings(history,{assets,trades},today);
  assert.equal(changes.get("IVV").gain,12);
  assert.equal(changes.get("GOLD").rate,-0.1);
  assert.equal(changes.get("EXUS").gain,1);
  assert.equal(changes.get("EXUS").rate,null);
  assert.equal(changes.get("CBA").gain,4);
  assert.equal(changes.has("BEMG"),false);
  assert.equal([...changes.values()].reduce((n,r)=>n+r.gain,0),dailyReturn(history,trades,today).gain);
  assert.equal(dailyHoldings(history.slice(1),{assets,trades},today).size,0);
  delete history[0].prices.GOLD;
  assert.equal(dailyHoldings(history,{assets,trades},today).has("GOLD"),false);
});

test("daily totals and holdings use December snapshots without changing the reporting baseline", () => {
  const data = {
    assets: [{id:"IVV", units:2, cost:100, price:99, weights:[100]}],
    trades: [],
    history: ["2026-12-30","2026-12-31","2027-01-01"].map((date,i) =>
      ({date, prices:{IVV:50+i}, value:100+2*i, cost:100})),
  };
  for (const date of ["2026-12-31","2027-01-01"]) {
    const {daily, changes} = dailySummary(data,date);
    assert.equal(daily.gain,2);
    assert.equal(changes.get("IVV").rate,daily.rate);
  }
  assert.deepEqual(comparableHistory(data).history.map(p=>p.date),["2027-01-01"]);
  assert.equal(dailySummary(data,"2027-01-03").daily,null);
  delete data.history[0].prices;
  assert.equal(dailySummary(data,"2026-12-31").changes.size,0);
  data.history[0].cost = 80;
  assert.equal(dailySummary(data,"2026-12-31").daily,null);
});
