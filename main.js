import L from "leaflet";
import { maplibreGL } from "@maplibre/maplibre-gl-leaflet";
import "maplibre-gl/dist/maplibre-gl.css";
import "leaflet/dist/leaflet.css";
import "@fontsource-variable/inter/index.css";
import "./style.css";
import {
  createIcons,
  CircleUserRound,
  Search,
  LocateFixed,
  Layers,
  ChevronDown,
  PencilLine,
  Zap,
  Sparkles,
  MapPin,
  CircleDot,
  Scan,
  ScanSearch,
  WandSparkles,
  ArrowLeft,
  Bookmark,
  Download,
  RotateCcw,
  X,
  LayoutGrid,
} from "lucide";
import { placements } from "./placement";
import { shapes } from "./shapes";
import {
  outline,
  length,
  evaluate,
  trimSpurs,
  waypoints,
  gpx,
} from "./geometry";

const $ = (id) => document.getElementById(id);
const icons = () =>
  createIcons({
    icons: {
      CircleUserRound,
      Search,
      LocateFixed,
      Layers,
      ChevronDown,
      PencilLine,
      Zap,
      Sparkles,
      MapPin,
      CircleDot,
      Scan,
      ScanSearch,
      WandSparkles,
      ArrowLeft,
      Bookmark,
      Download,
      RotateCcw,
      X,
      LayoutGrid,
    },
  });
function button(parent, label, click) {
  const b = document.createElement("button");
  b.textContent = label;
  b.onclick = click;
  parent.append(b);
  return b;
}
function select(group, index) {
  Array.from($(group).children).forEach((el, i) => {
    el.classList.toggle("active", i === index);
    el.setAttribute("aria-pressed", i === index);
  });
}
let timer;
function toast(msg) {
  clearTimeout(timer);
  $("toast").hidden = false;
  $("toast").textContent = msg;
  timer = setTimeout(() => ($("toast").hidden = true), 4200);
}
const dialog = document.querySelector("dialog"),
  content = $("content");
function open(title) {
  $("title").textContent = title;
  content.replaceChildren();
  dialog.showModal();
}
$("close").onclick = () => dialog.close();
dialog.onclick = (e) => {
  if (e.target === dialog) dialog.close();
};
$("guide").onclick = () => {
  open("Make GPS art with Route Ink");
  content.innerHTML =
    "<p>Search for a place or click the map to move the pin. Choose a distance and shape, or trace a photo.</p><p>Urban follows walking paths. Freestyle draws the exact outline, which can cross obstacles. Check your route before heading out.</p><p>Generate a route, then save it in this browser or download a GPX file for your GPS app.</p>";
};
const home = [47.515, 19.045];
let point = home,
  placement = 3,
  urban = true,
  miles = false,
  shape = "Heart",
  route,
  job,
  track;
const map = L.map("map", {
  zoomControl: false,
  zoomSnap: 0,
  zoomAnimation: false,
  attributionControl: false,
  minZoom: 3,
  maxZoom: 19,
});
L.control.attribution({ prefix: false, position: "bottomleft" }).addTo(map);
const osm =
  '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
const light = L.tileLayer(
  "https://basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png",
  {
    attribution: osm + ' © <a href="https://carto.com/attributions">CARTO</a>',
  },
);
const satellite = L.tileLayer(
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
  { attribution: "Imagery © Esri" },
);
const webglAvailable = !!document.createElement("canvas").getContext("webgl2");
let layer;
function changeLayer(index) {
  if (layer) map.removeLayer(layer);
  select("styles", index);
  if (index !== 0) {
    layer = (index === 1 ? light : satellite).addTo(map);
    return;
  }
  const streets = maplibreGL({
    style: "https://tiles.openfreemap.org/styles/liberty",
  });
  layer = streets;
  function fallback() {
    if (layer !== streets) return;
    changeLayer(1);
    toast("Street map unavailable. Showing the light map.");
  }
  if (!webglAvailable) return fallback();
  streets.addTo(map);
  const gl = streets.getMaplibreMap();
  let errors = 0;
  gl.on("idle", () => {
    errors = 0;
  });
  gl.on("error", (event) => {
    if (layer !== streets) return;
    if (!gl.getStyle() || ++errors >= 3) fallback();
    else console.warn(event.error);
  });
  gl.on("webglcontextlost", fallback);
}
const mobile = () => innerWidth <= 720;
function focusPoint() {
  const p = map.getSize();
  return L.point(
    mobile() ? p.x / 2 : p.x * 0.388,
    mobile()
      ? (document.querySelector("aside").getBoundingClientRect().top + 54) / 2
      : p.y * 0.526,
  );
}
function radius() {
  return [0, 0, 5, 30][placement];
}
function position() {
  const target = map.latLngToContainerPoint(point);
  const size =
    (((radius() * 1000) / 40075017) * 256 * 2 ** map.getZoom()) /
    Math.cos((point[0] * Math.PI) / 180);
  Object.assign($("radius").style, {
    left: target.x - size + "px",
    top: target.y - size + "px",
    width: 2 * size + "px",
    height: 2 * size + "px",
  });
  $("shade").hidden = !radius() || !!route;
}
function center() {
  const { x, y } = focusPoint();
  const r = mobile()
    ? Math.min(x * 0.92, y - 76)
    : Math.min(innerHeight * 0.424, x * 0.94);
  const zoom = Math.min(
    18,
    Math.log2(
      (Math.max(60, r) * 40075017 * Math.cos((point[0] * Math.PI) / 180)) /
        (256 * 1000 * (radius() || 2)),
    ),
  );
  map.setView(
    map.unproject(
      map.project(point, zoom).add(map.getSize().divideBy(2)).subtract([x, y]),
      zoom,
    ),
    zoom,
    { animate: false },
  );
  position();
}
center();
changeLayer(0);
const pin = L.marker(point, {
  draggable: true,
  icon: L.divIcon({
    className: "marker",
    html: '<div class="pin"></div>',
    iconSize: [25, 30],
    iconAnchor: [12, 29],
  }),
}).addTo(map);
map.on("move zoom", position);
map.on("resize", () => (route ? fit() : center()));
function move(latlng, recenter = true) {
  edit(false);
  point = [latlng.lat, latlng.lng];
  pin.setLatLng(point);
  recenter ? center() : position();
}
pin.on("dragend", () => move(pin.getLatLng(), false));
map.on("click", (e) => {
  if (!route) move(e.latlng, false);
});
$("reset").onclick = () => move(L.latLng(home));
$("plus").onclick = () => map.zoomIn();
$("minus").onclick = () => map.zoomOut();
$("layers").onclick = () => ($("styles").hidden = !$("styles").hidden);
Array.from($("styles").children).forEach(
  (b, i) =>
    (b.onclick = () => {
      changeLayer(i);
      $("styles").hidden = true;
    }),
);

$("locate").onclick = () =>
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => move(L.latLng(coords.latitude, coords.longitude)),
    () => toast("Location unavailable. Search for a place instead."),
    { timeout: 10000 },
  );
document.addEventListener("click", (e) => {
  for (const [id, parent] of [
    ["matches", "#search"],
    ["choices", "#distance"],
    ["styles", "nav"],
  ])
    if (!e.target.closest(parent)) $(id).hidden = true;
});
let search;
$("search").onsubmit = async (e) => {
  e.preventDefault();
  search?.abort();
  search = new AbortController();
  const q = $("query").value.trim(),
    matches = $("matches");
  matches.hidden = false;
  matches.textContent = "Searching…";
  try {
    const res = await fetch(
      "https://photon.komoot.io/api/?limit=6&q=" + encodeURIComponent(q),
      { signal: search.signal },
    );
    const { features } = await res.json();
    matches.replaceChildren();
    for (const {
      properties: p,
      geometry: {
        coordinates: [lng, lat],
      },
    } of features) {
      const label = [
        ...new Set([p.name, p.city, p.state, p.country].filter(Boolean)),
      ].join(", ");
      button(matches, label, () => {
        move(L.latLng(lat, lng));
        $("query").value = label;
        matches.hidden = true;
      }).type = "button";
    }
    if (!features.length) matches.textContent = "No places found.";
  } catch (error) {
    if (error.name !== "AbortError")
      matches.textContent =
        "Search unavailable. Click the map to set a location.";
  }
};
const factor = () => (miles ? 1.609344 : 1);
const km = () => Number($("length").value) * factor();
const format = (n) =>
  Number((n / factor()).toFixed(2)) + " " + $("unit").textContent;
function update() {
  $("caption").textContent = [
    "Click the map to set the starting point.",
    "Center the shape on the pin.",
    "Look for a route within 5 km of the pin.",
    "Check nearby streets for the closest shape match.",
  ][placement];
  $("note").textContent = urban
    ? "Walking routes must match the shape and stay within 10% of the distance."
    : "Freestyle follows the outline, even across obstacles.";
}
function group(id, fn) {
  Array.from($(id).children).forEach(
    (b, i) =>
      (b.onclick = () => {
        cancel();
        select(id, i);
        fn(i);
        update();
      }),
  );
}
group("placement", (i) => {
  placement = i;
  center();
});
group("mode", (i) => (urban = !i));
group("units", (i) => {
  const n = km();
  miles = !!i;
  $("unit").textContent = i ? "mi" : "km";
  $("length").value = Number((n / factor()).toFixed(2));
});
$("presets").onclick = () => ($("choices").hidden = !$("choices").hidden);
for (const n of [1, 3, 5, 10, 15, 20, 42])
  button($("choices"), n, () => {
    $("length").value = n;
    $("choices").hidden = true;
    cancel();
  });
$("length").oninput = () => cancel();
function tile(parent, name) {
  const b = button(parent, "", () => {
    cancel();
    shape = name;
    dialog.close();
    palette();
  });
  b.className = "tile" + (shape === name ? " active" : "");
  b.title = name;
  b.setAttribute("aria-label", name);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 40 40");
  const path = document.createElementNS(svg.namespaceURI, "path");
  path.setAttribute("d", shapes[name]);
  svg.append(path);
  b.append(svg);
}
function palette() {
  const tiles = $("tiles");
  tiles.replaceChildren();
  const all = button(tiles, "", () => {
    open("Choose a shape");
    content.className = "gallery";
    Object.keys(shapes).forEach((n) => tile(content, n));
  });
  all.className = "tile";
  all.innerHTML =
    '<i data-lucide="layout-grid"></i>All ' + Object.keys(shapes).length;
  const names = Object.keys(shapes).slice(0, 7);
  if (
    !names.includes(shape) ||
    (innerHeight <= 700 && mobile() && names.indexOf(shape) > 2)
  )
    names[0] = shape;
  names.forEach((n) => tile(tiles, n));
  icons();
}
dialog.onclose = () => (content.className = "");
$("custom").onclick = () => {
  open("Draw one continuous line");
  content.innerHTML =
    '<input aria-label="Trace a photo" type="file" accept="image/*"><p>Optionally choose a photo to trace. Draw again to start over.</p><canvas width="640" height="640"></canvas><button class="primary">Use shape</button>';
  const canvas = content.querySelector("canvas"),
    ctx = canvas.getContext("2d");
  content.querySelector("input").onchange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () =>
      (canvas.style.backgroundImage = "url(" + reader.result + ")");
    reader.readAsDataURL(file);
  };
  let points = [],
    drawing = false;
  function draw(e) {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) * 640) / rect.width,
      y = ((e.clientY - rect.top) * 640) / rect.height;
    points.push([x, y]);
    ctx.lineTo(x, y);
    ctx.stroke();
  }
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    drawing = true;
    points = [];
    ctx.clearRect(0, 0, 640, 640);
    ctx.beginPath();
    ctx.lineWidth = 7;
    ctx.strokeStyle = "#795dff";
    draw(e);
  };
  canvas.onpointermove = (e) => {
    if (drawing) draw(e);
  };
  canvas.onpointerup = canvas.onpointercancel = () => (drawing = false);
  content.querySelector("button").onclick = () => {
    const xs = points.map((p) => p[0]),
      ys = points.map((p) => p[1]);
    const w = Math.max(...xs) - Math.min(...xs),
      h = Math.max(...ys) - Math.min(...ys),
      s = 34 / Math.max(w, h);
    if (!(Math.max(w, h) > 15)) {
      content.querySelector("p").textContent = "Draw a longer line first.";
      return;
    }
    const cx = Math.min(...xs) + w / 2,
      cy = Math.min(...ys) + h / 2;
    shapes.Custom =
      "M" +
      points
        .map(([x, y]) => [20 + (x - cx) * s, 20 + (y - cy) * s].join(" "))
        .join(" L");
    cancel();
    shape = "Custom";
    palette();
    dialog.close();
  };
};
palette();
update();
function sample() {
  const path = document.querySelector("#tiles .active path");
  const total = path.getTotalLength();
  return Array.from({ length: 241 }, (_, i) => {
    const p = path.getPointAtLength((total * i) / 240);
    return [p.x, p.y];
  });
}
async function walking(target, signal) {
  const coords = waypoints(target)
    .map(([lat, lon]) => lon.toFixed(6) + "," + lat.toFixed(6))
    .join(";");
  const url =
    "https://routing.openstreetmap.de/routed-foot/route/v1/driving/" +
    coords +
    "?geometries=geojson&overview=full&steps=false";
  const response = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
  });
  const data = await response.json();
  if (!data.routes?.length) throw Error("No route");
  const points = data.routes[0].geometry.coordinates.map(([x, y]) => [y, x]);
  return evaluate(target, trimSpurs(points), km());
}
function cancel() {
  job?.abort();
  job = null;
  $("generate").innerHTML = '<i data-lucide="wand-sparkles"></i>Generate';
  icons();
}
$("generate").onclick = async () => {
  if (job) return cancel();
  if (!$("length").reportValidity() || !km()) return;
  job = new AbortController();
  const { signal } = job;
  const samples = sample();
  if (!urban) {
    cancel();
    show({
      name: shape,
      points: outline(samples, km(), point, placement === 0),
      type: "Freestyle outline",
    });
    return;
  }
  $("generate").textContent = "Checking nearby streets · Cancel";
  let plans = [];
  if (placement > 1) {
    try {
      plans = await placements(
        samples,
        km(),
        point,
        radius(),
        AbortSignal.any([signal, AbortSignal.timeout(6000)]),
      );
    } catch {
      if (signal.aborted) return;
    }
  }
  if (signal.aborted) return;
  if (!plans.length) plans = [{ samples, scale: 0.82, origin: point }];
  plans = plans.slice(0, [1, 1, 3, 5][placement]);
  let best, closest;
  for (let i = 0; i < plans.length; i++) {
    const plan = plans[i];
    $("generate").textContent =
      "Checking route " + (i + 1) + "/" + plans.length + " · Cancel";
    if (i) await new Promise((resolve) => setTimeout(resolve, 1100));
    if (signal.aborted) return;
    const target = outline(
      plan.samples,
      km() * plan.scale,
      plan.origin,
      placement === 0,
    );
    try {
      const candidate = await walking(target, signal);
      if (!candidate) continue;
      if (!closest || candidate.score < closest.score)
        closest = { ...candidate, plan };
      if (candidate.valid && (!best || candidate.score < best.score))
        best = { ...candidate, target };
      if (best?.score < 0.027) break;
    } catch {
      if (signal.aborted) return;
    }
    if (i === plans.length - 1 && !best && closest && !plan.refined) {
      const adjusted = (closest.plan.scale * km()) / length(closest.points);
      if (adjusted > 0.55 && adjusted < 1)
        plans.push({ ...closest.plan, scale: adjusted, refined: true });
    }
  }
  if (signal.aborted) return;
  cancel();
  if (best) {
    show({
      name: shape,
      points: best.points,
      target: best.target,
      type: "Walking route",
    });
    return;
  }
  open(closest ? "No close match for " + shape : "Walking routes unavailable");
  const message = document.createElement("p");
  message.textContent = closest
    ? "The routes we checked missed the shape or distance. Try a longer route or move the pin."
    : "Try another location or check your connection.";
  content.append(message);
  button(content, "Edit settings", () => dialog.close()).className = "primary";
  button(content, "Preview freestyle outline", () => {
    dialog.close();
    show({
      name: shape,
      points: outline(samples, km(), point, placement === 0),
      type: "Freestyle outline only. May cross obstacles.",
    });
  }).style.margin = "16px auto 4px";
};
function fit() {
  const bottom = document.querySelector("aside").getBoundingClientRect();
  map.fitBounds(track.getBounds(), {
    paddingTopLeft: [45, 86],
    paddingBottomRight: mobile()
      ? [45, innerHeight - bottom.top + 32]
      : [bottom.width + 55, 52],
    animate: false,
  });
}
function show(data) {
  route = data;
  pin.remove();
  track = L.featureGroup([
    L.polyline(route.points, { color: "white", weight: 9 }),
    L.polyline(route.points, { color: "#7652ff", weight: 5 }),
  ]).addTo(map);
  L.circleMarker(route.points[0], {
    color: "white",
    fillColor: "#fb7043",
    fillOpacity: 1,
    radius: 7,
  }).addTo(track);
  for (const id of ["options", "palette", "panel"]) $(id).hidden = true;
  $("result").hidden = false;
  $("summary").textContent = route.name + " · " + format(length(route.points));
  $("details").textContent = route.type;
  const compare = $("compare");
  compare.hidden = !route.target;
  compare.setAttribute("aria-pressed", "false");
  compare.textContent = "Show original shape";
  compare.onclick = null;
  if (route.target) {
    const guide = L.polyline(route.target, {
      color: "#dc481a",
      weight: 3,
      dashArray: "7 6",
      interactive: false,
    });
    compare.onclick = () => {
      if (track.hasLayer(guide)) track.removeLayer(guide);
      else track.addLayer(guide);
      compare.setAttribute("aria-pressed", track.hasLayer(guide));
      compare.textContent = track.hasLayer(guide)
        ? "Hide original shape"
        : "Show original shape";
    };
  }
  $("save").disabled = false;
  $("save").lastChild.textContent = "Save";
  fit();
  position();
}
function edit(recenter = true) {
  cancel();
  if (!route) return;
  map.removeLayer(track);
  route = null;
  pin.addTo(map);
  $("result").hidden = true;
  for (const id of ["options", "palette", "panel"]) $(id).hidden = false;
  if (recenter) center();
}
$("back").onclick = () => edit();
$("download").onclick = () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([gpx(route.points)], { type: "application/gpx+xml" }),
  );
  a.download = route.name + ".gpx";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
const saved = () => JSON.parse(localStorage.getItem("routeInk") || "[]");
$("save").onclick = () => {
  try {
    localStorage.setItem("routeInk", JSON.stringify([route, ...saved()]));
    $("save").lastChild.textContent = "Saved";
    $("save").disabled = true;
  } catch {
    toast("Storage unavailable. Download your GPX instead.");
  }
};
$("saved").onclick = () => {
  open("Saved routes");
  content.className = "list";
  try {
    const routes = saved();
    if (!routes.length)
      content.innerHTML =
        "<p>Generate a route and select Save to keep it in this browser.</p>";
    routes.forEach((r) =>
      button(
        content,
        r.name + " · " + format(length(r.points)) + " · " + r.type,
        () => {
          dialog.close();
          edit(false);
          show(r);
        },
      ),
    );
  } catch {
    content.textContent = "Browser storage is unavailable.";
  }
};
