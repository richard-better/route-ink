import { VectorTile } from "@mapbox/vector-tile";
import Pbf from "pbf";
import { outline, distance } from "./geometry.js";

// At zoom 13, each cell covers about 13 m in Budapest.
const zoom = 13,
  cells = 256,
  side = cells * 4,
  world = cells * 2 ** zoom;
const rad = Math.PI / 180;
function project([lat, lon]) {
  return [
    world * (0.5 + lon / 360),
    world * (0.5 - Math.asinh(Math.tan(lat * rad)) / (2 * Math.PI)),
  ];
}
function unproject(x, y) {
  return [
    Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / world))) / rad,
    360 * (x / world - 0.5),
  ];
}
export function isTrail(tags) {
  if (
    ["private", "no"].includes(tags.access) ||
    tags.foot === "no" ||
    tags.surface === "paved"
  )
    return false;
  if (tags.class === "track") return true;
  return (
    tags.class === "path" &&
    (tags.subclass === "path" ||
      (tags.subclass === "footway" && tags.surface === "unpaved"))
  );
}
async function roads(url, x, y, grid, trails, signal) {
  const res = await fetch(url, { signal });
  if (!res.ok) throw Error("Missing street data");
  const layer = new VectorTile(new Pbf(new Uint8Array(await res.arrayBuffer())))
    .layers.transportation;
  if (!layer) return;
  for (let i = 0; i < layer.length; i++) {
    const feature = layer.feature(i);
    if (
      feature.type !== 2 ||
      ![
        "minor",
        "tertiary",
        "secondary",
        "primary",
        "path",
        "pedestrian",
        "service",
        "track",
        "living_street",
      ].includes(feature.properties.class) ||
      ["private", "no"].includes(feature.properties.access) ||
      feature.properties.foot === "no"
    )
      continue;
    const trail = isTrail(feature.properties);
    const scale = cells / feature.extent;
    for (const line of feature.loadGeometry()) {
      for (let j = 1; j < line.length; j++) {
        const a = line[j - 1],
          b = line[j],
          steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * scale);
        for (let k = 0; k <= steps; k++) {
          const ratio = k / (steps || 1);
          const cx = x + Math.round((a.x + (b.x - a.x) * ratio) * scale),
            cy = y + Math.round((a.y + (b.y - a.y) * ratio) * scale);
          if (cx >= 0 && cy >= 0 && cx < side && cy < side) {
            grid[cy * side + cx] = 0;
            if (trail) trails[cy * side + cx] = 0;
          }
        }
      }
    }
  }
}
// Two passes approximate the distance to the nearest street in grid cells.
function distances(grid) {
  for (const step of [1, -1]) {
    for (let y = 1; y < side - 1; y++)
      for (let x = 1; x < side - 1; x++) {
        const i = step === 1 ? y * side + x : grid.length - 1 - y * side - x;
        const above = i - step * side;
        grid[i] = Math.min(
          grid[i],
          grid[i - step] + 1,
          grid[above] + 1,
          grid[above - 1] + 1.414,
          grid[above + 1] + 1.414,
        );
      }
  }
}
const recentGrids = [];
async function streetGrid(left, top, signal) {
  const cached = recentGrids.find((g) => g.left === left && g.top === top);
  if (cached) return cached;
  const trails = new Float32Array(side * side).fill(100);
  const grid = new Float32Array(side * side).fill(100);
  const res = await fetch("https://tiles.openfreemap.org/planet", { signal });
  const {
    tiles: [template],
  } = await res.json();
  const tasks = [];
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      const url = template
        .replace("{z}", zoom)
        .replace("{x}", left + i)
        .replace("{y}", top + j);
      tasks.push(roads(url, i * cells, j * cells, grid, trails, signal));
    }
  const results = await Promise.allSettled(tasks);
  signal.throwIfAborted();
  if (results.every((r) => r.status === "rejected"))
    throw Error("Map data unavailable");
  distances(grid);
  distances(trails);
  const data = { left, top, grid, trails };
  if (results.every((r) => r.status === "fulfilled")) {
    recentGrids.unshift(data);
    recentGrids.length = Math.min(2, recentGrids.length);
  }
  return data;
}
export function trailShare(points, nearTrail) {
  let total = 0,
    onTrail = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      km = distance(a, b);
    total += km;
    const steps = Math.ceil(km / 0.01);
    for (let j = 0; j < steps; j++) {
      const t = (j + 0.5) / steps;
      if (nearTrail([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]))
        onTrail += km / steps;
    }
  }
  return total ? Math.min(1, onTrail / total) : 0;
}
export async function placements(
  samples,
  km,
  point,
  limit,
  signal,
  round = 0,
  preferTrails = false,
) {
  const [px, py] = project(point);
  let left = Math.round(px / cells) - 2,
    top = Math.round(py / cells) - 2;
  let { grid, trails } = await streetGrid(left, top, signal);
  const cellKm = (40075 * Math.cos(point[0] * rad)) / world;
  // Best nearby can move the search window toward a trail-rich tile.
  if (preferTrails && limit > 10) {
    let best = 0,
      shiftX = 0,
      shiftY = 0;
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 4; x++) {
        let count = 0;
        for (let j = 0; j < cells; j++)
          for (let i = 0; i < cells; i++) {
            if (trails[(y * cells + j) * side + x * cells + i] === 0) count++;
          }
        if (count > best) {
          best = count;
          shiftX = [-2, -1, 1, 2][x];
          shiftY = [-2, -1, 1, 2][y];
        }
      }
    if (best > 500 && (shiftX || shiftY)) {
      left += shiftX;
      top += shiftY;
      ({ grid, trails } = await streetGrid(left, top, signal));
    }
  }
  function nearTrail(p) {
    const [u, v] = project(p);
    const x = Math.round(u) - left * cells,
      y = Math.round(v) - top * cells;
    if (x < 0 || y < 0 || x >= side || y >= side) return false;
    const i = y * side + x;
    return trails[i] * cellKm <= 0.018 && trails[i] <= grid[i];
  }
  if (!limit) return { plans: [], nearTrail };
  const choices = [];
  // Detailed outlines lose more distance when the router trims tight turns.
  const normalized = outline(samples, 1, point);
  const span = Math.max(...normalized.map((p) => distance(point, p)));
  const scales = preferTrails
    ? span < 0.16
      ? [0.86, 0.92, 0.98]
      : [0.72, 0.77, 0.82]
    : [0.8, 0.86, 0.92];
  const centerX = px - left * cells,
    centerY = py - top * cells;
  for (const angle of [0, -6, 6, -12, 12]) {
    const cos = Math.cos(angle * rad),
      sin = Math.sin(angle * rad);
    const rotated = samples.map(([x, y]) => [
      x * cos - y * sin,
      y * cos + x * sin,
    ]);
    for (const scale of scales) {
      let margin = 0;
      const offsets = outline(rotated, km * scale, point)
        .filter((_, i) => i % 3 === 0)
        .map((p) => {
          const [x, y] = project(p);
          const dx = Math.round(x - px),
            dy = Math.round(y - py);
          margin = Math.max(margin, Math.abs(dx), Math.abs(dy));
          return dx + dy * side;
        });
      margin += 2;
      for (
        let y = margin + (Math.floor(round / 5) % 5);
        y < side - margin;
        y += 5
      )
        for (let x = margin + (round % 5); x < side - margin; x += 5) {
          const away = Math.hypot(x - centerX, y - centerY) * cellKm;
          if (away > limit) continue;
          let error = 0,
            hits = 0;
          for (const offset of offsets) {
            const index = y * side + x + offset;
            const d = grid[index];
            if (preferTrails && trails[index] <= d + 1 && trails[index] < 5)
              hits++;
            error += d * d;
            if (error > (preferTrails ? 2000 : 900)) break;
          }
          if (preferTrails ? error < 2000 && hits >= 8 : error < 900)
            choices.push({
              x,
              y,
              rotated,
              scale,
              score:
                (error - hits * 36) / offsets.length +
                away * 0.06 +
                Math.abs(angle) * 0.016,
            });
        }
    }
  }
  choices.sort((a, b) => a.score - b.score);
  const selected = [];
  for (const c of choices) {
    if (selected.every((s) => Math.hypot(s.x - c.x, s.y - c.y) * cellKm > 0.45))
      selected.push(c);
    if (selected.length === 18) break;
  }
  return {
    nearTrail,
    plans: selected.map((c) => ({
      samples: c.rotated,
      scale: c.scale,
      origin: unproject(left * cells + c.x, top * cells + c.y),
    })),
  };
}
