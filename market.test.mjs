import test from "node:test";
import assert from "node:assert/strict";
import { yahooQuote, prices } from "./app/market.mjs";
import { asxMovement } from "./app/dashboard.mjs";

const chart = { meta: { symbol:"IVV.AX", currency:"AUD", regularMarketPrice:75.88,
  regularMarketTime:1798516829, chartPreviousClose:70 },
  timestamp:[1798082390,1798516000,1798516829],
  indicators:{quote:[{close:[75.55000305,null,75.88]}]} };
const feed = {chart:{result:[chart]}};

test("refresh bypasses app cache and uses the actual prior ASX close across holidays", async t => {
  t.mock.method(globalThis,"fetch",async (url, options) => {
    assert.equal(options.cache,"no-store");
    return Response.json(feed);
  });
  const {IVV} = await prices(["IVV"]);
  assert.equal(IVV.close,75.55);
  assert.equal(IVV.closeDate,"2026-12-24");
  assert.equal(IVV.session,"2026-12-29");
  assert.match(IVV.source,/Sydney/);
  assert.equal(yahooQuote(feed,"CBA"),null);
  const rows = [{id:"IVV",units:814,...IVV},{type:"Metal",id:"GOLD",units:4}];
  assert.equal(asxMovement(rows,{IVV}).gain.toFixed(2),"268.62");
  assert.equal(asxMovement(rows,{}),null);
  assert.equal(asxMovement([...rows,{id:"CBA",units:1,...IVV}],{IVV,CBA:{...IVV,session:"2026-12-24"}}),null);
});

test("Yahoo name prefers the full name and falls back to the short name", () => {
  const quote = extra => yahooQuote({chart:{result:[{...chart,meta:{...chart.meta,...extra}}]}}, "IVV");
  assert.equal(quote({longName:" Full ETF ",shortName:"Short"}).name,"Full ETF");
  assert.equal(quote({longName:"IVV.AX",shortName:"Short"}).name,"Short");
  assert.equal(quote({}).name,undefined);
});
