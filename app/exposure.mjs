export const names = [
  "United States",
  "Developed ex-US & AU",
  "Australia",
  "Emerging & Frontier Markets",
  "Precious metals",
];
export const labels = [...names, "Unclassified"];
const defaults = { IVV: 0, IOZ: 2, CBA: 2, EXUS: 1, BEMG: 3 };
export function weights(asset, overrides = {}) {
  if (asset.type === "Metal") return [0, 0, 0, 0, 100];
  if (overrides[asset.id]) return overrides[asset.id];
  // Original workbook order: US, AU, Asia, Europe, Other.
  // Broad geography alone does not establish market classification.
  const [us = 0, au = 0] = asset.weights || [];
  if ((!us && !au) || ["EXUS", "BEMG"].includes(asset.id)) {
    const index = defaults[asset.id];
    if (index != null) return names.map((_, i) => (i === index ? 100 : 0));
  }
  return [us, 0, au, 0, 0];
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
  URNM: [14.77, 42.55, 11.90, 14.22, 0],
};

export function regionalReview(data) {
  const changes = {};
  const assets = data.assets.map(asset => {
    const { id } = asset;
    const split = reviewed[id];
    if (!split || asset.type === "Metal") return asset;
    if (asset.autoRegions !== true &&
        split.every((n, i) => data.plan?.mix?.[id]?.[i] === n)) return asset;
    changes[id] = [...split];
    return { ...asset, autoRegions: false };
  });
  return {
    changes,
    updated: { ...data, assets, plan: { ...data.plan, mix: { ...data.plan?.mix, ...changes } } },
  };
}

// Upgrade only the exact previous review. Later manual edits take precedence.
export function includeFrontier(data) {
  const plan = data.plan;
  if (plan?.includesFrontier || !plan?.mix?.URNM) return data;
  const previous = [14.77, 42.55, 11.90, 2.34, 0];
  const matches = previous.every((n, i) => plan.mix.URNM[i] === n);
  const mix = matches ? { ...plan.mix, URNM: [...reviewed.URNM] } : plan.mix;
  return { ...data, plan: { ...plan, mix, includesFrontier: true } };
}
