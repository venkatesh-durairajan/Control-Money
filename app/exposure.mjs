export const names = [
  "United States",
  "Developed ex-US & AU",
  "Australia",
  "Emerging & Frontier Markets",
  "Precious metals",
  "Other Commodities",
];
export const labels = [...names, "Unclassified"];
// Older plans stored five market percentages.
export const withCommodities = split => split.length === 5 ? [...split, 0] : split;
const defaults = { IVV: 0, IOZ: 2, CBA: 2, EXUS: 1, BEMG: 3 };
export function weights(asset, overrides = {}) {
  if (asset.type === "Metal") return [0, 0, 0, 0, 100, 0];
  if (overrides[asset.id]) return withCommodities(overrides[asset.id]);
  // Original workbook order: US, AU, Asia, Europe, Other.
  // Broad geography alone does not establish market classification.
  const [us = 0, au = 0] = asset.weights || [];
  if ((!us && !au) || ["EXUS", "BEMG"].includes(asset.id)) {
    const index = defaults[asset.id];
    if (index != null) return names.map((_, i) => (i === index ? 100 : 0));
  }
  return [us, 0, au, 0, 0, 0];
}
export function breakdown(asset, overrides) {
  const split = weights(asset, overrides);
  return [...split, Math.max(0, 100 - split.reduce((a, b) => a + b, 0))];
}
export function tracked(rows) {
  const sorted = [...rows].sort((a, b) => (b.value || 0) - (a.value || 0));
  return {
    sorted,
    owned: sorted.filter((r) => r.units > 0).length,
    watch: sorted.filter((r) => !r.units).map((r) => r.id),
  };
}

export function automaticMix(assets, saved, regions) {
  return Object.fromEntries(assets
    .filter(a => a.type !== "Metal" && regions[a.id]?.weights &&
      (a.autoRegions ?? !saved?.[a.id]?.some(n => n > 0)))
    .map(a => [a.id, regions[a.id].weights]));
}

// Manual planning estimates from 30 Dec 2026. The residual is unclassified.
const reviewed = {
  ASIA: [0, 1.96, 0, 98.04, 0],
  SEMI: [61.29, 11.58, 0, 27.13, 0],
  DTCR: [51.47, 12.24, 8.16, 28.13, 0],
  WIRE: [9.91, 61.12, 12.74, 16.23, 0],
  URNM: [14.77, 42.55, 11.90, 14.22, 0, 16.52],
};

export function regionalReview(data) {
  const changes = {};
  const assets = data.assets.map(asset => {
    const { id } = asset;
    const split = reviewed[id] && withCommodities(reviewed[id]);
    if (!split || asset.type === "Metal") return asset;
    if (asset.autoRegions !== true &&
        split.every((n, i) => (data.plan?.mix?.[id]?.[i] ?? 0) === n)) return asset;
    changes[id] = [...split];
    return { ...asset, autoRegions: false };
  });
  return {
    changes,
    updated: { ...data, assets, plan: { ...data.plan, mix: { ...data.plan?.mix, ...changes } } },
  };
}

// Both dated reviews left physical uranium in the residual. Preserve custom edits.
export function upgradeExposure(data) {
  const plan = data.plan;
  const split = plan?.mix?.URNM;
  if (split?.length !== 5) return data;
  const matches = [2.34, 14.22].some(emerging =>
    [14.77, 42.55, 11.90, emerging, 0].every((n, i) => split[i] === n));
  if (!matches) return data;
  return { ...data, plan: { ...plan, mix: { ...plan.mix, URNM: [...reviewed.URNM] } } };
}
