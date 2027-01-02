import { breakdown, labels } from "./exposure.mjs";
export const sum = (a) => a.reduce((s, n) => s + n, 0);
export function positions({ assets, trades }) {
  const keys = new Set();
  const rows = assets.map((a) => {
    if (a.managementFee != null && (!Number.isFinite(a.managementFee) ||
        a.managementFee < 0 || a.managementFee > 100))
      throw Error("Annual management fee must be between 0% and 100%.");
    const { id, units, cost, price, weights } = a;
    if (
      !/^[A-Z0-9-]{1,14}$/.test(id) ||
      keys.has(id) ||
      ![units, ...weights].every((n) => Number.isFinite(n) && n >= 0) ||
      sum(weights) > 100.00001 ||
      [cost, price].some((n) => n != null && (!Number.isFinite(n) || n < 0))
    )
      throw Error(
        "Check ticker, quantities, cost and regional weights (maximum 100%).",
      );
    keys.add(id);
    return { ...a };
  });
  const seen = new Set();
  for (const t of [...trades].sort((a, b) => a.date.localeCompare(b.date))) {
    const a = rows.find((r) => r.id === t.id);
    if (t.action === "DRP") {
      const key = t.id + "/" + t.ex;
      if (seen.has(key)) throw Error("This distribution is already recorded.");
      seen.add(key);
      if (
        !a ||
        a.type === "Metal" ||
        !t.ex ||
        !t.date ||
        t.ex > t.date ||
        !Number.isFinite(t.amount) ||
        t.amount <= 0 ||
        ![t.units, t.price, t.credit, t.balance].every(
          (n) => Number.isFinite(n) && n >= 0,
        ) ||
        (t.units > 0 && !t.price) ||
        t.fee !== 0
      )
        throw Error("Check the DRP statement amounts and dates.");
      if (t.included || !t.units) continue;
    }
    if (
      !a ||
      !["Buy", "Sell", "DRP"].includes(t.action) ||
      !t.date ||
      !(t.units > 0 && t.price > 0 && t.fee >= 0)
    )
      throw Error("Invalid transaction or missing holding");
    if (t.action !== "Sell") {
      a.cost =
        a.units && a.cost == null
          ? null
          : (a.cost || 0) + t.units * t.price + t.fee;
      a.units += t.units;
    } else {
      if (t.units > a.units + 1e-9)
        throw Error("Sale exceeds available units on " + t.date);
      if (a.cost != null) a.cost *= Math.max(0, 1 - t.units / a.units);
      a.units = Math.max(0, a.units - t.units);
      if (a.units < 1e-9) {
        a.units = 0;
        a.cost = 0;
      }
    }
  }
  return rows.map((a) => {
    const value = !a.units ? 0 : a.price > 0 ? a.units * a.price : null;
    return {
      ...a,
      value,
      gain: value == null || a.cost == null ? null : value - a.cost,
    };
  });
}
export function summary(rows, overrides = {}) {
  const known = rows.filter((r) => r.gain != null);
  const value = sum(rows.map((r) => r.value || 0)),
    cost = sum(known.map((r) => r.cost)),
    gain = sum(known.map((r) => r.gain));
  const mix = labels.map((name) => ({ name, value: 0 }));
  for (const row of rows)
    breakdown(row, overrides).forEach((weight, i) => {
      mix[i].value += ((row.value || 0) * weight) / 100;
    });
  return { value, cost, gain, mix };
}
export async function workbook(file, read) {
  const [h, c, m, t] = await Promise.all(
    ["Holdings", "Country Allocation", "Metals Holdings", "Transactions"].map(
      (sheet) => read(file, { sheet }),
    ),
  );
  const assets = h
    .slice(4, 23)
    .filter((r) => r[0])
    .map((r) => {
      const units = r[4] || 0,
        w = c.find((x) => x[0] === r[0]);
      return {
        id: r[0],
        name: r[1],
        type: r[2],
        units,
        cost: r[15] ?? (r[9] != null ? r[9] * units : null),
        price: r[8] || (units && r[3] ? r[3] / units : null),
        source: r[8] ? "Workbook" : "Saved estimate",
        // Workbook columns B–F: US, Australia, Asia, Europe, Other.
        weights: Array.from(
          { length: 5 },
          (_, i) => +(100 * (w?.[i + 1] || 0)).toFixed(6),
        ),
      };
    });
  for (const r of m.slice(4, 6))
    if (r[1])
      assets.push({
        id: r[0].toUpperCase(),
        name: r[0],
        type: "Metal",
        units: r[1],
        cost: r[2],
        price: r[5] || null,
        source: "Workbook",
        weights: [],
      });
  const trades = t
    .slice(4)
    .filter((r) => r[1])
    .map((r) => ({
      date: new Date(r[0]).toISOString().slice(0, 10),
      id: r[1],
      action: r[2],
      units: r[3],
      price: r[4],
      fee: r[5] || 0,
      notes: r[7] || "",
    }));
  if (!assets.length) throw Error("No holdings in workbook");
  return { assets, trades };
}

// A new purchase creates both a zero-opening asset and a Buy in one save.
export function holdingRemoval(data, id) {
  const asset = data.assets.find(a => a.id === id);
  if (!asset) return { blocked: "Holding no longer exists. Reload the portfolio." };
  const linked = data.trades.filter(t => t.id === id);
  if (linked.some(t => t.action === "DRP") || data.upcoming?.some(t => t.id === id))
    return { blocked: "Review linked statements or planned payments for " + id + " in Dividends before removing this holding." };
  const buy = linked[0];
  if (linked.length && (linked.length !== 1 || buy.action !== "Buy" || asset.units !== 0))
    return { blocked: "Review " + id + " in Transactions first. Remove linked trades only if entered by mistake. For a sale, record a Sell." };
  const next = {
    ...data,
    assets: data.assets.filter(a => a.id !== id),
    trades: data.trades.filter(t => t.id !== id),
  };
  if (data.plan?.mix && Object.hasOwn(data.plan.mix, id)) {
    const mix = { ...data.plan.mix };
    delete mix[id];
    next.plan = { ...data.plan, mix };
  }
  return { next, buy };
}
