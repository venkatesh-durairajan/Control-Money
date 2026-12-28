import test from "node:test";
import assert from "node:assert/strict";
import { yearly } from "./app/yearly.mjs";

const point = (date, value, price = value) => ({date, value, prices:{IVV:price}});
const history = [point("2026-12-31",90), point("2027-01-01",100),
  point("2027-12-31",115), point("2028-12-31",128.8)];
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-9);

test("calendar years compound, include leap years and ignore future quotes", () => {
  const [a,b,c] = yearly(history,[],"2029-01-01");
  near(a.rate,.15);
  near(a.xirr,1.15**(365/364)-1);
  near(b.rate,.12);
  near(b.cagr,Math.sqrt(1.288)-1);
  assert.equal(c.rate,null);
  assert.deepEqual(yearly(history,[],"2026-12-31"),[]);
  assert.equal(yearly(history,[],"2027-05-01")[0].rate,null);
});
test("flows are counted once, reinvested units lift portfolio but not price return", () => {
  const points = [...history.slice(0,3),point("2028-06-01",220,115)];
  const trades = [{date:"2028-01-01",action:"Buy",units:10,price:10,fee:0},
    {date:"2028-03-01",action:"Sell",units:1,price:10,fee:0},
    {date:"2028-05-01",action:"DRP",amount:15}];
  const r = yearly(points,trades,"2028-06-01")[1];
  near(r.rate,15/(115+100*152/153-10*92/153));
  assert.equal(r.xirr,null);
  assert.equal(yearly(points,[],"2028-06-01","IVV")[1].rate,0);
});
test("missing year-end prevents bridging a gap", () => {
  const points = [point("2027-04-01",100),point("2027-12-30",110),
    point("2028-02-01",120),point("2028-12-31",140)];
  const [a,b] = yearly(points,[],"2029-01-01");
  assert.ok(a.partial && b.partial);
  assert.equal(b.cagr,null);
  assert.equal(yearly(points,[],"2029-01-01","BEMG")[0].rate,null);
});
