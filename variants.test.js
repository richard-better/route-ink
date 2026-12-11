import { test } from "node:test";
import assert from "node:assert/strict";
import { variations, freestyle, distinct } from "./variants.js";
import { length, distance } from "./geometry.js";

const point = [47.515, 19.045];
const path = [
  [0, 1],
  [1, 0],
  [2, 1],
  [1, 2],
  [0, 1],
];
test("regeneration yields four new placements inside the chosen radius", () => {
  const plans = [0, 1].flatMap((round) => variations(path, point, 5, round, 4));
  assert.equal(new Set(plans.map((p) => p.origin.join())).size, 8);
  for (const plan of plans) {
    assert.ok(distance(point, plan.origin) <= 5);
    assert.ok(Math.abs(length(freestyle(plan, 10, false)) - 10) < 0.01);
  }
});
test("manual variations rotate around the same starting pin", () => {
  const routes = variations(path, point, 0, 0, 4).map((p) =>
    freestyle(p, 10, true),
  );
  assert.equal(new Set(routes.map((r) => r[1].join())).size, 4);
  for (const r of routes) assert.deepEqual(r[0], point);
});
test("rejects duplicate or reversed walks but keeps distinct routes", () => {
  const [first, other] = variations(path, point, 5, 0, 2).map((p) =>
    freestyle(p, 10, false),
  );
  assert.equal(distinct(first, [first], 10), false);
  assert.equal(distinct(first, [first.toReversed()], 10), false);
  assert.equal(distinct(other, [first], 10), true);
});
