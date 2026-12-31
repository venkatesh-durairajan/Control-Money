import test from "node:test";
import assert from "node:assert/strict";
import { contributors, statusFor } from "./app/marketHelp.mjs";
test("status boundaries use percentage points and distinguish missing data", () => {
  assert.equal(statusFor(9,10),"On target");
  assert.equal(statusFor(11,10),"On target");
  assert.equal(statusFor(8.99,10),"Underweight");
  assert.equal(statusFor(11.01,10),"Overweight");
  assert.equal(statusFor(7,0),"No target");
  assert.equal(statusFor(null,10),"Unavailable");
});
test("market shares use priced portfolio value and omit empty holdings", () => {
  const rows = [{id:"URNM",value:100},{id:"IVV",value:9900},{id:"BEMG",value:0},{id:"X",value:null}];
  const mix = {URNM:[14.77,42.55,11.9,14.22,0,16.52]};
  const [uranium] = contributors(rows,mix,5,10000);
  assert.equal(uranium.weight,16.52);
  assert.equal(uranium.share.toFixed(4),"0.1652");
  assert.deepEqual(contributors(rows,mix,0,10000).map(a=>a.id),["IVV","URNM"]);
  assert.deepEqual(contributors(rows,mix,3,10000).map(a=>a.id),["URNM"]);
  assert.deepEqual(contributors(rows,mix,5,0),[]);
});
