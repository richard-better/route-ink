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
