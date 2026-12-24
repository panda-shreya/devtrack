import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computeDropPosition } from "../src/features/kanban/kanban-position.ts";

describe("Kanban fractional drop positioning", () => {
  it("returns 1000 when dropping into an empty column", () => {
    const pos = computeDropPosition([], "issue-1", 0);
    assert.equal(pos, 1000);
  });

  it("halves first position when inserted at index 0 above positive items", () => {
    const column = [
      { id: "issue-2", position: 1000 },
      { id: "issue-3", position: 2000 },
    ];
    const pos = computeDropPosition(column, "issue-1", 0);
    assert.equal(pos, 500);
  });

  it("offsets backward when first item position is at or below 1", () => {
    const column = [{ id: "issue-2", position: 0.5 }];
    const pos = computeDropPosition(column, "issue-1", 0);
    assert.equal(pos, -999.5);
  });

  it("adds 1000 when dropped at the end of a column", () => {
    const column = [
      { id: "issue-1", position: 1000 },
      { id: "issue-2", position: 2500 },
    ];
    const pos = computeDropPosition(column, "issue-3", 2);
    assert.equal(pos, 3500);
  });

  it("computes exact midpoint between adjacent cards", () => {
    const column = [
      { id: "issue-1", position: 1000 },
      { id: "issue-3", position: 1000 },
      { id: "issue-2", position: 2000 },
    ];
    const pos = computeDropPosition(column, "issue-3", 1);
    assert.equal(pos, 1500);
  });
});
