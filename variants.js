import { outline, distance } from "./geometry.js";

export function variations(samples, point, limit, round, count) {
  const plans = [];
  for (let i = 0; i < count; i++) {
    const n = round * count + i;
    const direction = n * 2.39996323;
    const offset =
      n === 0 ? 0 : Math.min(limit, 4) * (0.2 + 0.75 * ((n * 0.618034) % 1));
    const origin = [
      point[0] + (Math.sin(direction) * offset) / 111.195,
      point[1] +
        (Math.cos(direction) * offset) /
          (111.195 * Math.cos((point[0] * Math.PI) / 180)),
    ];
    const angle = n === 0 ? 0 : ((((n * 17) % 47) - 23) * Math.PI) / 180;
    const c = Math.cos(angle),
      s = Math.sin(angle);
    plans.push({
      origin,
      scale: [0.8, 0.85, 0.76, 0.9][n % 4],
      samples: samples.map(([x, y]) => [x * c - y * s, x * s + y * c]),
    });
  }
  return plans;
}
export function freestyle(plan, km, start) {
  return outline(plan.samples, km, plan.origin, start);
}
export function distinct(points, others, km) {
  // Compare positions along the whole track, including routes with a shared start.
  return others.every((other) => {
    let difference = 0;
    for (let i = 0; i < 16; i++) {
      const p = points[Math.floor((points.length * i) / 16)];
      let closest = Infinity;
      for (const q of other) closest = Math.min(closest, distance(p, q));
      difference += closest;
    }
    return difference / 16 > km * 0.005;
  });
}
