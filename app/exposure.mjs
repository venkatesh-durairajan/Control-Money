export const names = [
  "United States",
  "Developed ex-US & AU",
  "Australia",
  "Emerging markets",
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
