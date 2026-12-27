import { test } from "node:test";
import assert from "node:assert/strict";
import { spotQuotes } from "./app/metals.mjs";

const feed = {
  status: "success", currency: "AUD", unit: "toz",
  timestamps: { metal: "2026-12-24T22:00:02Z" },
  metals: { gold: 5500, silver: 65 },
};
test("Latest returns both AUD spot prices with Sydney quote time", () => {
  const q = spotQuotes(feed);
  assert.equal(q.GOLD.price, 5500);
  assert.equal(q.SILVER.price, 65);
  assert.match(q.GOLD.source, /25\/12\/26.*9:00.*Sydney/);
});
test("invalid or missing quotes cannot overwrite saved prices", () => {
  for (const patch of [{currency:"USD"}, {unit:"g"}, {status:"error"}, {timestamps:null}])
    assert.deepEqual(spotQuotes({...feed,...patch}), {});
  assert.deepEqual(Object.keys(spotQuotes({...feed, metals:{gold:1,silver:-1}})), ["GOLD"]);
});
