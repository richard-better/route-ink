import { test } from "node:test";
import assert from "node:assert/strict";
import { outline, length, gpx } from "./geometry.js";

const square = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
  [0, 0],
];
test("closed paths preserve the target length at different latitudes", () => {
  for (const lat of [-52, 0, 47.51, 70]) {
    const path = outline(square, 10, [lat, 19]);
    assert.deepEqual(path.at(-1), path[0]);
    assert.ok(Math.abs(length(path) - 10) < 0.001);
  }
});
test("manual routes start at the pin and keep open drawings open", () => {
  const pin = [47.515, 19.045];
  const path = outline(square.slice(0, 4), 5, pin, true);
  assert.deepEqual(path[0], pin);
  assert.notDeepEqual(path.at(-1), pin);
});
test("GPX records track points in latitude, longitude order", () => {
  assert.match(
    gpx([
      [47, 19],
      [48, 20],
    ]),
    /<trkseg><trkpt lat="47" lon="19"\/><trkpt lat="48" lon="20"\/><\/trkseg>/,
  );
});

import { evaluate, trimSpurs, waypoints } from "./geometry.js";
const pine = [
  [20, 3],
  [10, 15],
  [15, 15],
  [7, 23],
  [13, 23],
  [4, 32],
  [18, 32],
  [18, 37],
  [22, 37],
  [22, 32],
  [36, 32],
  [27, 23],
  [33, 23],
  [25, 15],
  [30, 15],
  [20, 3],
];
const tree = outline(pine, 10, [47.515, 19.045]);
test("retains the branch corners and trunk when selecting waypoints", () => {
  assert.deepEqual(waypoints(tree), tree);
});
test("accepts a close pine but rejects a river loop of the same length", () => {
  assert.ok(evaluate(tree, tree, 10).valid);
  const river = outline(
    [
      [0, 0],
      [1, 0],
      [1, 5],
      [0, 5],
      [0, 0],
    ],
    10,
    [47.515, 19.045],
  );
  assert.equal(evaluate(tree, river, 10).valid, false);
});
test("rejects a missing trunk, detours and excess distance independently", () => {
  const missing = tree.filter((_, i) => i !== 7 && i !== 8);
  assert.equal(evaluate(tree, missing, length(missing)).valid, false);
  const detour = tree.slice();
  detour.splice(5, 0, [47.55, 19.06]);
  assert.equal(evaluate(tree, detour, length(detour)).valid, false);
  assert.equal(evaluate(tree, tree, 8).valid, false);
});
test("removes nested out-and-back spurs without cutting across streets", () => {
  const [a, b, c, d, e] = tree;
  assert.deepEqual(trimSpurs([a, b, c, d, c, b, e]), [a, b, e]);
});
