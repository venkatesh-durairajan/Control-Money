import test from "node:test";
import assert from "node:assert/strict";
import { analyse, comparison, holdingRankings } from "./app/insights.mjs";
import { parseFund } from "./app/sources.mjs";
import snapshot from "./app/api/insights/snapshot.json" with { type: "json" };
const row = (id, value) => ({ id, units: 1, value });
test("combines share classes before taking the minimum overlap", () => {
  const a = analyse([row("A", 60), row("B", 40)], {
    A: {
      stocks: [
        ["GOOG US", "Alphabet", "IT", 10],
        ["GOOGL US", "Alphabet", "IT", 20],
      ],
    },
    B: { stocks: [["GOOG US", "Alphabet", "IT", 25]] },
  });
  assert.equal(a.pairs[0].value, 0.25);
  assert.equal(a.companies[0].value, 28);
  assert.equal(a.sectors.find((s) => s.name === "Unclassified").value, 72);
});
test("CBA direct plus IOZ, metals, unknown funds, missing quotes and zero positions", () => {
  const a = analyse(
    [
      row("IOZ", 100),
      { ...row("CBA", 20), gain: 5 },
      { ...row("GOLD", 10), type: "Metal", gain: -1 },
      row("UNKNOWNETF", 10),
      row("ABC", null),
      { ...row("NDQ", 0), units: 0 },
    ],
    snapshot.funds,
  );
  assert.equal(a.total, 140);
  assert.equal(a.missing[0].id, "ABC");
  assert.deepEqual(a.unknown, ["UNKNOWNETF"]);
  assert.deepEqual(
    a.gains.map((x) => x.gain),
    [5, -1],
  );
  assert.ok(Math.abs(a.companies[0].value - 29.83) < 1e-8);
  assert.ok(
    Math.abs(a.sectors.reduce((sum, x) => sum + x.value, 0) - 140) < 1e-8,
  );
  assert.equal(a.pairs.length, 0);
});
test("AUD translation, lagged US session, no return from a single close", () => {
  const points = ["2026-12-22", "2026-12-23"].map((date) => ({
    date,
    value: 100,
  }));
  const markets = [
    { "2026-12-22": 100, "2026-12-23": 120 },
    { "2026-12-21": 100, "2026-12-22": 100 },
    { "2026-12-21": 0.6, "2026-12-22": 0.75 },
  ];
  const [au, us] = comparison(points, [], markets);
  assert.ok(Math.abs(au.rate - 0.2) < 1e-8);
  assert.ok(Math.abs(us.rate + 0.2) < 1e-8);
  assert.equal(comparison(points.slice(1), [], markets), null);
  delete markets[0]["2026-12-23"];
  assert.equal(comparison(points, [], markets)[0], null);
});
test("issuer parsing handles quoted fields, rejects missing data", () => {
  const f = parseFund(
    "NDQ",
    'Date,2026-12-24\nTicker,Name,Asset Class,Sector,Weight (%)\nABC UW,"ABC, Inc",Equities,Healthcare,99',
  );
  assert.equal(f.date, "2026-12-24");
  assert.deepEqual(f.stocks[0], ["ABC US", "ABC, Inc", "Health Care", 99]);
  assert.throws(() => parseFund("IOZ", "unavailable"));
});

test("rank return on cost separately from dollar gain for open positions", () => {
  const holdings = [
    ["NDQ", 35000, 20000], ["IVV", 49000, 12000], ["CBA", 0, 7500],
    ["ASIA", 10000, 7000], ["EXUS", 2000, 40], ["A", 100, -20], ["B", 5000, -100],
  ].map(([id, cost, gain]) => ({ ...row(id, cost + gain), cost, gain }));
  const ranks = holdingRankings(analyse(holdings, {}).gains);
  const ids = list => list.map(a => a.id);
  assert.deepEqual(ids(ranks.best), ["ASIA", "NDQ", "IVV"]);
  assert.deepEqual(ids(ranks.worst), ["A", "B", "EXUS"]);
  assert.deepEqual(ids(ranks.largestGains), ["NDQ", "IVV", "CBA"]);
  assert.deepEqual(ids(ranks.largestLosses), ["B", "A"]);
});
