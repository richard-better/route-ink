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
