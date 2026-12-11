export function distance([lat, lng], [y, x]) {
  const rad = Math.PI / 180;
  return (
    12742 *
    Math.asin(
      Math.sqrt(
        Math.sin(((lat - y) * rad) / 2) ** 2 +
          Math.cos(lat * rad) *
            Math.cos(y * rad) *
            Math.sin(((lng - x) * rad) / 2) ** 2,
      ),
    )
  );
}
export function length(points) {
  return points.slice(1).reduce((sum, p, i) => sum + distance(points[i], p), 0);
}
export function outline(points, km, [lat, lng], start = false) {
  const scale =
    km /
    points
      .slice(1)
      .reduce(
        (n, [x, y], i) => n + Math.hypot(points[i][0] - x, points[i][1] - y),
        0,
      );
  const center = [0, 1].map((i) => {
    const values = points.map((p) => p[i]);
    return (Math.min(...values) + Math.max(...values)) / 2;
  });
  const [cx, cy] = start ? points[0] : center;
  return points.map(([x, y]) => [
    lat - ((y - cy) * scale) / 111.195,
    lng + ((x - cx) * scale) / (111.195 * Math.cos((lat * Math.PI) / 180)),
  ]);
}
export function gpx(points) {
  return (
    '<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="Route Ink" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Route Ink</name><trkseg>' +
    points.map(([lat, lon]) => `<trkpt lat="${lat}" lon="${lon}"/>`).join("") +
    "</trkseg></trk></gpx>"
  );
}

// Keep turns even when they fall between evenly spaced waypoints.
export function waypoints(path, maxGap = 9) {
  const result = [path[0]];
  const tolerance = length(path) * 0.003;
  function split(a, b) {
    let max = 0,
      corner;
    for (let i = a + 1; i < b; i++) {
      const error =
        distance(path[i], path[a]) +
        distance(path[i], path[b]) -
        distance(path[a], path[b]);
      if (error > max) {
        max = error;
        corner = i;
      }
    }
    if (max > tolerance || b - a > maxGap) {
      const mid = max > tolerance ? corner : Math.floor((a + b) / 2);
      split(a, mid);
      split(mid, b);
    } else result.push(path[b]);
  }
  split(0, path.length - 1);
  return result;
}
export function trimSpurs(points) {
  const path = [];
  for (const p of points) {
    if (path.length && distance(path.at(-1), p) < 0.0001) continue;
    if (path.length > 1 && distance(path.at(-2), p) < 0.001) path.pop();
    else path.push(p);
  }
  return path;
}
function resample(path, count) {
  const step = length(path) / (count - 1);
  const result = [path[0]];
  let passed = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i],
      d = distance(a, b);
    while (
      d &&
      result.length < count - 1 &&
      result.length * step <= passed + d
    ) {
      const t = (result.length * step - passed) / d;
      result.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
    passed += d;
  }
  result.push(path.at(-1));
  return result;
}
export function evaluate(target, points, km, trail = false) {
  if (points.length < 2 || length(points) < 0.05) return null;
  const expected = resample(target, 161),
    actual = resample(points, 161);
  const span = Math.max(...expected.map((p) => distance(expected[0], p)));
  const sizeError = Math.abs(length(points) / km - 1);
  // Check both missing features and extra detours, in traversal order.
  function deviations(a, b) {
    return a.map((p, i) => {
      let nearest = Infinity;
      for (
        let j = Math.max(0, i - 12);
        j <= Math.min(b.length - 1, i + 12);
        j++
      )
        nearest = Math.min(nearest, distance(p, b[j]));
      return nearest / span;
    });
  }
  const errors = [
    ...deviations(expected, actual),
    ...deviations(actual, expected),
  ];
  const mean = errors.reduce((a, b) => a + b) / errors.length,
    peak = Math.max(...errors);
  const closed = distance(target[0], target.at(-1)) < 0.001;
  const valid =
    mean < (trail ? 0.037 : 0.024) &&
    peak < (trail ? 0.18 : 0.085) &&
    sizeError < 0.1 &&
    (!closed || distance(points[0], points.at(-1)) < 0.01);
  return { valid, score: mean + peak * 0.25 + sizeError * 0.08, points };
}
