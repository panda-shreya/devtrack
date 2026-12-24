export interface PositionedItem {
  id: string;
  position?: number | undefined;
}

/**
 * Computes a fractional ordering position for an item inserted at `targetIndex`
 * inside `orderedColumnIssues` so drags persist without rewriting sibling rows.
 */
export function computeDropPosition(
  orderedColumnIssues: readonly PositionedItem[],
  movingIssueId: string,
  targetIndex: number,
): number {
  const siblings = orderedColumnIssues.filter((item) => item.id !== movingIssueId);
  if (siblings.length === 0) return 1000;

  const clampedIndex = Math.max(0, Math.min(targetIndex, siblings.length));
  if (clampedIndex === 0) {
    const firstPos = siblings[0]?.position ?? 1000;
    return firstPos > 1 ? firstPos / 2 : firstPos - 1000;
  }

  if (clampedIndex >= siblings.length) {
    const lastPos = siblings[siblings.length - 1]?.position ?? 0;
    return lastPos + 1000;
  }

  const prevPos = siblings[clampedIndex - 1]?.position ?? 0;
  const nextPos = siblings[clampedIndex]?.position ?? prevPos + 1000;
  if (prevPos === nextPos) return prevPos + 0.5;
  return (prevPos + nextPos) / 2;
}
