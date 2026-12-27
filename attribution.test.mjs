import test from "node:test";
import assert from "node:assert/strict";
import { attribution } from "./app/attribution.mjs";

const assets = ["IVV","NDQ"].map(id => ({id, units:10, price:11, cost:80, weights:[100]}));
const history = [{date:"2026-12-31",prices:{IVV:1,NDQ:1}},
  {date:"2027-01-01",prices:{IVV:10,NDQ:10}}];
const today = "2028-01-01";
const trade = {id:"IVV",action:"Buy",date:"2027-07-01",units:2.5,price:10,fee:1};

test("common baseline, fractional buys, fees, net sales and reinvested units", () => {
  const trades = [trade,{...trade,id:"NDQ",action:"Sell",units:2},
    {...trade,action:"DRP",units:1,amount:10,fee:0,ex:"2027-06-01",credit:0,balance:0}];
  const {from,groups,holdings} = attribution({assets,history,trades},today);
  assert.equal(from,"2027-01-01");
  assert.equal(groups[0].result.net,26);
  assert.equal(groups[0].result.gain,22.5);
  assert.equal(groups[1].result.net,-19);
  assert.equal(groups[1].result.gain,7);
  assert.ok(holdings.get("IVV") > .19 && holdings.get("IVV") < .21);
  assert.equal(groups[1].result.xirr,holdings.get("NDQ"));
  const moved = attribution({assets:assets.map(a=>({...a,group:"Core"})),history,trades},today);
  assert.equal(moved.groups[0].result.gain,29.5);
  assert.equal(moved.groups[0].result.net,7);
});
test("withhold unsupported returns and keep live values before tracking", () => {
  assert.equal(attribution({assets,trades:[]},today).groups[0].value,110);
  const recent = attribution({assets:[{...assets[0],units:0,cost:0}],trades:[trade],history},today);
  assert.equal(recent.holdings.get("IVV"), null);
  const base = attribution({assets,history,trades:[]},today);
  assert.ok(Math.abs(base.holdings.get("IVV")-.1)<1e-9);
  assert.equal(attribution({assets,history,trades:[]},"2027-12-31").holdings.get("IVV"),null);
  assert.equal(attribution({assets:[{...assets[0],price:null}],history,trades:[]},today).groups[0].result,null);
});
