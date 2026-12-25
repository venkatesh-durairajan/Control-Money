export const groups = ["Core", "Satellite"];

export function groupOf(asset) {
  if (groups.includes(asset.group)) return asset.group;
  return ["IVV", "IOZ", "EXUS", "BEMG"].includes(asset.id)
    ? "Core"
    : "Satellite";
}

export function holdingGroups(rows) {
  return groups
    .map((name) => {
      const members = rows.filter((a) => groupOf(a) === name);
      const value = members.reduce((total, a) => total + (a.value ?? 0), 0);
      return {
        name,
        members,
        value,
        partial: members.some((a) => a.value == null),
      };
    })
    .filter((group) => group.members.length);
}
