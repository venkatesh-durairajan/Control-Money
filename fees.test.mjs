import test from "node:test";
import assert from "node:assert/strict";
import { estimateFees, issuerFee } from "./app/fees.mjs";
import { positions } from "./app/model.mjs";

const fund = (id, value, extra) => ({ id, type: "ETF", units: 1, value, ...extra });

test("issuer rates are annual percentages for Australian listings", () => {
  for (const [id, rate] of Object.entries({ IVV:0.04, IOZ:0.05, EXUS:0.14, BEMG:0.35,
    NDQ:0.48, ASIA:0.67, URNM:0.69, SEMI:0.45, WIRE:0.65, DTCR:0.39 }))
    assert.equal(issuerFee(id).rate, rate);
});

test("ETF weighted rate excludes shares, metals, missing data and zero units", () => {
  const result = estimateFees([fund("IVV",30000), fund("NDQ",10000),
    fund("BEMG",0,{units:0}),fund("NEW",500),fund("IOZ",null),
    fund("CBA",3000,{type:"Share"}),fund("GOLD",6000,{type:"Metal"})]);
  assert.equal(result.annual,60);
  assert.equal(result.average,0.15);
  assert.equal(result.largest,"NDQ");
  assert.deepEqual(result.missing,["NEW","IOZ"]);
  assert.equal(result.funds.length,5);
  assert.equal(result.funds[0].group,"Satellite");
  assert.equal(result.funds[1].group,"Core");
  assert.equal(estimateFees([fund("NEW",500)]).average,null);
});

test("manual fee overrides include zero and leave gains intact", () => {
  const rows = managementFee => positions({assets:[{...fund("IVV",10000),
    weights:[],price:10000,cost:9000,managementFee}], trades:[]});
  assert.equal(estimateFees(rows(0)).annual,0);
  assert.equal(estimateFees(rows(null)).annual,4);
  assert.equal(estimateFees(rows(0.3)).annual,30);
  assert.equal(rows(0.3)[0].gain,1000);
  for (const rate of [-1,101,"0.2",NaN]) assert.throws(()=>rows(rate),/management fee/);
});

import { directoryRate } from "./app/feeDirectory.mjs";
const directory = (rows) => '<table><tr><th>ASX Code</th><th>Mgmt Fee</th></tr>' +
  rows.map(([id, rate]) => '<tr><td><a>' + id + '</a></td><td>' + rate + '</td></tr>').join('') + '</table>';

test("directory matches only exact tickers and labelled percentages", () => {
  const table = directory([["VAST","1%"],["VAS","0.07%"],["XYZ","—"],["ABC","0%"]]);
  assert.equal(directoryRate(table,"VAS"),0.07);
  assert.equal(directoryRate(table,"ABC"),0);
  assert.equal(directoryRate(table,"VA"),null);
  assert.equal(directoryRate(table,"XYZ"),null);
  assert.equal(directoryRate(table.replace("Mgmt Fee","Yield"),"VAS"),null);
  assert.equal(directoryRate(table + directory([["VAS","0.09%"]]),"VAS"),null);
});

test("manual and issuer rates take priority over directory rates", () => {
  const estimate = (id, extra) => estimateFees([fund(id,10000,{directoryFee:0.07,...extra})]);
  assert.equal(estimate("VAS").annual.toFixed(2),"7.00");
  assert.equal(estimate("VAS",{managementFee:0}).annual,0);
  assert.equal(estimate("IVV").annual,4);
  assert.equal(estimate("VAS",{directoryFee:-1}).average,null);
});

import snapshot from "./app/directory.json" with { type: "json" };
test("saved directory covers VAS and contains only valid percentage rates", () => {
  assert.equal(snapshot.rates.VAS, 0.07);
  for (const [id, rate] of Object.entries(snapshot.rates)) {
    assert.match(id,/^[A-Z0-9-]{1,14}$/);
    assert.ok(Number.isFinite(rate) && rate >= 0 && rate <= 100);
  }
});
