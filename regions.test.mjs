import test from "node:test";
import assert from "node:assert/strict";
import {parseRegions} from "./app/regions.mjs";
import {automaticMix,breakdown} from "./app/exposure.mjs";

test("issuer country codes, cash and unknown countries", () => {
  const csv = 'Fund ASX Code,BEMG\nDate,2026-12-30\nTicker,Name,Asset Class,Country,Weight (%)\nA,"One, Ltd",Equity,TW,80\nB,Two,Equity,,18\nC,Cash,Cash,US,2';
  const result = parseRegions("BEMG", csv);
  assert.deepEqual(breakdown({id:"BEMG"},{BEMG:result.weights}), [0,0,0,80,0,0,20]);
  assert.throws(()=>parseRegions("NDQ", csv));
  assert.throws(()=>parseRegions("BEMG", csv.split("\nB,")[0]));
});
test("issuer data can be enabled without losing manual weights", () => {
  const regions = {SEMI:parseRegions("SEMI", '"countryData":[{"label":"UNITED STATES","value":60},{"label":"Japan","value":40}],"date":"2026-12-30"')};
  const saved = {SEMI:[100,0,0,0,0]};
  const a = {id:"SEMI"};
  assert.deepEqual(automaticMix([a],saved,regions),{});
  assert.deepEqual(automaticMix([a],{},regions).SEMI,[60,40,0,0,0,0]);
  assert.deepEqual(automaticMix([{...a,autoRegions:true}],saved,regions).SEMI,[60,40,0,0,0,0]);
  assert.equal(saved.SEMI[0],100);
});

test("Kazakhstan joins emerging exposure and physical uranium remains separate", () => {
  const csv = 'Fund ASX Code,URNM\nDate,2026-12-30\nTicker,Name,Asset Class,Country,Weight (%)\nA,One,Equities,Kazakhstan,11.88\nB,Two,Equities,China,2.34\nC,SPROTT PHYSICAL URANIUM TRUST,Equities,,16.52\nE,Cash,Cash,,0.04\nD,Other,Equities,Canada,69.22';
  assert.deepEqual(parseRegions("URNM",csv).weights,[0,69.22,0,14.22,0,16.52]);
});
