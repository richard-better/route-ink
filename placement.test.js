import { test } from "node:test";
import assert from "node:assert/strict";
import { isTrail, trailShare } from "./placement.js";
import { evaluate, outline } from "./geometry.js";

test("trail preference distinguishes tracks and unpaved paths from sidewalks and restricted ways", () => {
  for (const tags of [
    { class: "track" },
    { class: "path", subclass: "path" },
    { class: "path", subclass: "footway", surface: "unpaved" },
  ])
    assert.equal(isTrail(tags), true);
  for (const tags of [
    { class: "minor", surface: "unpaved" },
    { class: "path", subclass: "footway" },
    { class: "path", subclass: "platform" },
    { class: "track", surface: "paved" },
    { class: "track", access: "private" },
    { class: "track", foot: "no" },
  ])
    assert.equal(isTrail(tags), false);
});
test("trail estimate is weighted by distance, independent of vertex density", () => {
  const points = [
    [0, 0],
    [0, 0.0001],
    [0, 0.0003],
    [0, 0.001],
    [0, 0.01],
  ];
  const portion = trailShare(points, ([, lon]) => lon < 0.004);
  assert.ok(Math.abs(portion - 0.4) < 0.01);
  assert.equal(
    trailShare(points, () => false),
    0,
  );
});
test("trail mode retains length, closure and shape requirements", () => {
  const center = [47.515, 19.045];
  const square = outline(
    [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
      [0, 0],
    ],
    10,
    center,
  );
  assert.equal(evaluate(square, square, 10, true).valid, true);
  assert.equal(evaluate(square, square, 8, true).valid, false);
  const open = square.map((p) => [...p]);
  open.at(-1)[0] += 0.001;
  assert.equal(evaluate(square, open, 10, true).valid, false);
  const river = outline(
    [
      [0, 0],
      [1, 0],
      [1, 5],
      [0, 5],
      [0, 0],
    ],
    10,
    center,
  );
  assert.equal(evaluate(square, river, 10, true).valid, false);
});
