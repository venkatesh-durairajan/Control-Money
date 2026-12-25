import test from "node:test";
import assert from "node:assert/strict";
import { schedule, contributions } from "./app/contributions.mjs";

test("only purchases through today count, independently per fund", () => {
  const date = "2027-01-15";
  const history = schedule(null, [100, 50], "2026-12-25");
  const buy = { action: "Buy", date, price: 20, units: 3, fee: 5, id: "EXUS" };
  const [jan, feb] = contributions([
    buy, buy, {...buy, id:"BEMG", units:1.5},
    {...buy, id:"BEMG", action:"DRP"}, {...buy, action:"Sell"},
    {...buy, date:"2026-12-31"}, {...buy, date:"2027-01-16"},
  ], history, 2027, date);
  assert.deepEqual(jan.actual, [120, 30]);
  assert.deepEqual(jan.remaining, [0, 20]);
  assert.equal(feb.future, true);
  assert.deepEqual(feb.target, [100, 50]);
});

test("saved changes preserve earlier months and carry forward into January", () => {
  const history = schedule({monthly:[100,50]}, [200,60], "2027-12-01");
  const year = contributions([], history, 2027, "2028-01-01");
  assert.deepEqual(year[10].target, [100,50]);
  assert.deepEqual(year[11].target, [200,60]);
  assert.deepEqual(contributions([],history,2028,"2028-01-01")[0].target,[200,60]);
});
