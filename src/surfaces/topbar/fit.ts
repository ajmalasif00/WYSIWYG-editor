/**
 * Decide which top bar groups move into "More" for a given width.
 * Pure, so it can be unit-tested at every width from 320 to 1280.
 */
export type GroupMeasure = { id: string; width: number; overflow?: number };

export function fitGroups(
  groups: GroupMeasure[],
  available: number,
  moreWidth: number,
): Set<string> {
  const total = groups.reduce((s, g) => s + g.width, 0);
  const hidden = new Set<string>();
  if (total <= available) return hidden;
  let used = total;
  const budget = available - moreWidth;
  const order = groups.filter((g) => g.overflow != null).sort((a, b) => a.overflow! - b.overflow!);
  for (const g of order) {
    if (used <= budget) break;
    hidden.add(g.id);
    used -= g.width;
  }
  return hidden;
}
