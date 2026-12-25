import test from "node:test";
import assert from "node:assert/strict";
import { holdingGroups } from "./app/groups.mjs";
import { positions, summary } from "./app/model.mjs";
import { record } from "./app/history.mjs";
test("group changes affect display only, including zero-unit holdings", () => {
  const data = {
    assets: ["NDQ", "IVV", "IOZ", "EXUS", "BEMG", "GOLD"].map((id) => ({
      id,
      units: id === "BEMG" ? 0 : 2,
      price: 10,
      cost: 12,
      weights: [],
    })),
    trades: [],
  };
  const rows = positions(data);
  const [core, satellite] = holdingGroups(rows);
  assert.deepEqual(
    core.members.map((a) => a.id),
    ["IVV", "IOZ", "EXUS", "BEMG"],
  );
  assert.deepEqual(
    satellite.members.map((a) => a.id),
    ["NDQ", "GOLD"],
  );
  assert.equal(core.value + satellite.value, summary(rows).value);
  const changed = structuredClone(data);
  changed.assets[0].group = "Core";
  const updated = positions(changed);
  assert.equal(holdingGroups(updated)[0].value, 80);
  assert.deepEqual(summary(updated), summary(rows));
  assert.deepEqual(record(changed).history, record(data).history);
});
