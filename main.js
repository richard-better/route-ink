import L from "leaflet";
import { maplibreGL } from "@maplibre/maplibre-gl-leaflet";
import "maplibre-gl/dist/maplibre-gl.css";
import "leaflet/dist/leaflet.css";
import "@fontsource-variable/inter/index.css";
import "./style.css";
import { nightStyle } from "./night.js";
import {
  createIcons,
  CircleHelp,
  Building2,
  Mountain,
  PenTool,
  Crosshair,
  Route,
  ArrowUpRight,
  Search,
  LocateFixed,
  Layers,
  ChevronDown,
  PencilLine,
  MapPin,
  CircleDot,
  Scan,
  ScanSearch,
  ArrowLeft,
  Bookmark,
  Download,
  RotateCcw,
  X,
  LayoutGrid,
} from "lucide";
import { variations, freestyle, distinct } from "./variants";
import { placements, trailShare } from "./placement";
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
      CircleHelp,
      Building2,
      Mountain,
      PenTool,
      Crosshair,
      Route,
      ArrowUpRight,
      Search,
      LocateFixed,
      Layers,
      ChevronDown,
      PencilLine,

      MapPin,
      CircleDot,
      Scan,
      ScanSearch,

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
    "<p>Search for a place or click the map to move the pin. Choose a distance and shape, or trace a photo.</p><p>Urban follows walking paths. Trail favors unpaved paths and tracks. Trail percentages estimate how much of a route runs near mapped trails. Freestyle draws the exact outline, which can cross obstacles. Check your route before heading out.</p><p>Compare up to four routes. Open a map to save its route or download a GPX file. Regenerate checks new variations.</p>";
};
const home = [47.515, 19.045];
let point = home,
  placement = 3,
  mode = "Urban",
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
L.control.attribution({ prefix: false, position: "bottomright" }).addTo(map);
const satelliteUrl =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
const webglAvailable = !!document.createElement("canvas").getContext("webgl2");
let layer,
  styleIndex = 0;
function changeLayer(index) {
  if (layer) map.removeLayer(layer);
  styleIndex = index;
  select("styles", index);
  layer = basemap(map, index);
}
function basemap(owner, index) {
  function imagery() {
    return L.tileLayer(satelliteUrl, { attribution: "Imagery © Esri" }).addTo(
      owner,
    );
  }
  if (index === 2) return imagery();
  if (!webglAvailable) {
    if (owner === map) {
      select("styles", 2);
      styleIndex = 2;
    }
    return imagery();
  }
  const streets = maplibreGL({ style: null }).addTo(owner);
  function fallback() {
    if (!owner.hasLayer(streets)) return;
    if (owner === map) {
      changeLayer(2);
      toast("Map unavailable. Showing satellite imagery.");
    } else {
      owner.removeLayer(streets);
      imagery();
    }
  }
  const gl = streets.getMaplibreMap();
  let errors = 0;
  gl.on("idle", () => {
    errors = 0;
  });
  gl.on("error", (event) => {
    if (!owner.hasLayer(streets)) return;
    if (!gl.getStyle() || ++errors >= 3) fallback();
    else console.warn(event.error);
  });
  gl.on("webglcontextlost", fallback);
  gl.setStyle(
    "https://tiles.openfreemap.org/styles/" +
      (index === 0 ? "liberty" : "positron"),
    index === 0 ? { transformStyle: nightStyle } : {},
  );
  return streets;
}
const mobile = () => innerWidth <= 760;
function sidebarWidth() {
  return document.querySelector("aside").getBoundingClientRect().right + 16;
}
function focusPoint() {
  const p = map.getSize();
  return L.point(
    mobile() ? p.x / 2 : (p.x + sidebarWidth() - 56) / 2,
    mobile()
      ? (document.querySelector("aside").getBoundingClientRect().top + 58) / 2
      : p.y * 0.51,
  );
}
function radius() {
  return [0, 0, 5, 30][placement];
}
function position() {
  const target = map.latLngToContainerPoint(point);
  $("coords").hidden = !!route;
  $("coords").querySelector("span").textContent = point
    .map(
      (v, i) =>
        Math.abs(v).toFixed(4) +
        "°" +
        (i ? (v < 0 ? "W" : "E") : v < 0 ? "S" : "N"),
    )
    .join("   ");
  $("hint").hidden = innerHeight < 680 && mobile();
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
    ? Math.min(x * 0.84, y - 77)
    : Math.min(
        innerHeight * 0.4,
        x - sidebarWidth() - 18,
        innerHeight / 2 - 92,
      );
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
    iconSize: [32, 32],
    iconAnchor: [16, 16],
  }),
}).addTo(map);
new ResizeObserver(([entry]) => {
  document.documentElement.style.setProperty(
    "--sheet",
    entry.target.offsetHeight + "px",
  );
}).observe(document.querySelector("aside"));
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
$("coords").onclick = center;
$("reset").onclick = () => {
  move(L.latLng(home));
  $("query").value = "";
};
document.addEventListener("keydown", (e) => {
  if (
    e.key === "/" &&
    !document.querySelector("dialog[open]") &&
    !e.target.matches("input") &&
    !e.metaKey &&
    !e.ctrlKey
  ) {
    e.preventDefault();
    $("query").focus();
  }
  if (e.key === "Escape")
    for (const id of ["matches", "styles", "choices"]) $(id).hidden = true;
});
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
function measure() {
  const value = Number($("length").value);
  if (document.activeElement !== $("slider"))
    $("slider").max = Math.max(42, Math.ceil(value / 10) * 10);
  $("slider").value = value;
  $("slider").style.setProperty(
    "--fill",
    (100 * (Number($("slider").value) - 0.5)) / ($("slider").max - 0.5) + "%",
  );
  $("length").style.width =
    Math.max(1.3, $("length").value.length * 0.64) + "em";
}
$("slider").oninput = () => {
  $("length").value = $("slider").value;
  measure();
};
function update() {
  measure();
  $("hint").textContent = format(radius()) + " radius";
  $("reach").textContent = radius()
    ? format(radius())
    : placement
      ? "Centered"
      : "Start pin";
  $("caption").textContent = [
    "Click the map to set the starting point.",
    "Center the shape on the pin.",
    "Look for routes within " + format(5) + " of the pin.",
    "Find nearby streets that fit your shape.",
  ][placement];
  if (mode === "Freestyle" && placement > 1)
    $("caption").textContent = "Place four outlines near the pin.";
  if (mode === "Trail" && placement === 3)
    $("caption").textContent = "Favor nearby tracks and unpaved paths.";
  $("note").textContent =
    mode === "Trail"
      ? "Looser shapes on paths and roads. Trail share is estimated."
      : mode === "Urban"
        ? "Walking routes stay within 10% of your distance."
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
group("mode", (i) => (mode = ["Urban", "Trail", "Freestyle"][i]));
group("units", (i) => {
  const n = km();
  miles = !!i;
  $("unit").textContent = i ? "mi" : "km";
  $("length").min = (0.5 / factor()).toFixed(2);
  $("length").max = (200 / factor()).toFixed(2);
  $("length").value = Number((n / factor()).toFixed(2));
});
$("presets").onclick = () => ($("choices").hidden = !$("choices").hidden);
for (const n of [1, 3, 5, 10, 15, 20, 42])
  button($("choices"), n, () => {
    $("length").value = n;
    measure();
    $("choices").hidden = true;
    cancel();
  });
$("length").oninput = () => {
  measure();
  cancel();
};
function tile(parent, name) {
  const b = button(parent, "", () => {
    cancel();
    shape = name;
    dialog.close();
    palette();
  });
  b.className = "tile" + (shape === name ? " active" : "");
  b.title = name;
  b.setAttribute("aria-pressed", shape === name);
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
  $("browse").onclick = () => {
    open("Choose a shape");
    content.className = "gallery";
    Object.keys(shapes).forEach((n) => tile(content, n));
  };
  $("chosen").textContent = shape;
  const names = [
    "Heart",
    "Star",
    "Pine",
    "Bolt",
    "Moon",
    "Cat",
    "Fish",
    "Butterfly",
    "House",
    "Diamond",
  ];
  if (!names.includes(shape)) names[0] = shape;
  else if (names.indexOf(shape) > 4 && mobile()) {
    const i = names.indexOf(shape);
    [names[0], names[i]] = [shape, names[0]];
  }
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
    ctx.strokeStyle = "#bdf450";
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
matchMedia("(max-width:760px)").addEventListener("change", palette);
function sample() {
  const path = document.querySelector("#tiles .active path");
  const total = path.getTotalLength();
  return Array.from({ length: 241 }, (_, i) => {
    const p = path.getPointAtLength((total * i) / 240);
    return [p.x, p.y];
  });
}
async function walking(target, signal) {
  const coords = waypoints(target, mode === "Trail" ? 18 : 9)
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
  return evaluate(target, trimSpurs(points), km(), mode === "Trail");
}
const versions = $("versions"),
  grid = $("grid");
let round = 0,
  results = [],
  previous = [],
  previews = [];
function disposeMaps() {
  for (const { mini } of previews) mini.remove();
  previews = [];
}
function cancel() {
  job?.abort();
  job = null;
  disposeMaps();
  versions.close();
  results = [];
  previous = [];
  grid.replaceChildren();
}
function drawTrack(owner, data, small = false) {
  const lines = L.featureGroup([
    L.polyline(data.points, { color: "#13201d", weight: small ? 7 : 9 }),
    L.polyline(data.points, { color: "#c6ff54", weight: small ? 4 : 5 }),
  ]).addTo(owner);
  L.circleMarker(data.points[0], {
    color: "white",
    fillColor: "#fd874c",
    fillOpacity: 1,
    radius: small ? 5 : 7,
  }).addTo(lines);
  return lines;
}
function preview(data, i) {
  const card = grid.children[i];
  card.replaceChildren();
  const node = document.createElement("div");
  node.className = "mini";
  node.setAttribute("aria-label", "Map of route " + (i + 1));
  card.append(node);
  const openRoute = button(card, format(length(data.points)), () => {
    versions.close();
    show(data);
  });
  openRoute.className = "openRoute";
  const badge = document.createElement("b");
  badge.textContent = i + 1;
  openRoute.prepend(badge);
  if (data.trailPercent != null) {
    const tag = document.createElement("div");
    tag.className = "trailTag";
    tag.textContent =
      (data.trailPercent < 30 ? "Mixed · " : "") +
      "~" +
      data.trailPercent +
      "% trail";
    card.append(tag);
  }
  const action = document.createElement("span");
  action.textContent = "Open ↗";
  openRoute.append(action);
  openRoute.setAttribute(
    "aria-label",
    "Open route " + (i + 1) + ", " + format(length(data.points)),
  );
  const mini = L.map(node, {
    zoomSnap: 0,
    zoomAnimation: false,
    attributionControl: false,
    maxZoom: 19,
    minZoom: 3,
  });
  L.control.attribution({ prefix: false, position: "bottomright" }).addTo(mini);
  mini.zoomControl.setPosition("topright");
  const lines = drawTrack(mini, data, true);
  const frame = () =>
    mini.invalidateSize().fitBounds(lines.getBounds(), {
      paddingTopLeft: [18, 24],
      paddingBottomRight: [18, 30],
      animate: false,
    });
  frame();
  basemap(mini, styleIndex);
  previews.push({ mini, frame });
}
function renderResults() {
  if (!versions.open) return;
  while (previews.length < results.length)
    preview(results[previews.length], previews.length);
}
function showGrid() {
  versions.showModal();
  renderResults();
  previews.forEach((p) => p.frame());
}
window.addEventListener("resize", () => {
  if (versions.open)
    requestAnimationFrame(() => previews.forEach((p) => p.frame()));
});
$("leave").onclick = cancel;
versions.oncancel = cancel;
$("regenerate").onclick = () => {
  round++;
  generate();
};
$("generate").onclick = () => {
  if (!$("length").reportValidity() || !km()) return;
  round = 0;
  generate();
};
function waitingCards() {
  grid.replaceChildren();
  grid.classList.add("busy");
  for (let i = 0; i < 4; i++) {
    const card = document.createElement("article");
    card.className = "version";
    const waiting = document.createElement("div");
    waiting.className = "waiting";
    waiting.append(
      document.querySelector("#tiles .active svg").cloneNode(true),
      "Finding route " + (i + 1) + "…",
    );
    card.append(waiting);
    grid.append(card);
  }
}
async function generate() {
  job?.abort();
  job = new AbortController();
  const { signal } = job;
  const samples = sample();
  const trail = mode === "Trail";
  disposeMaps();
  previous = [...previous, ...results.map((r) => r.points)].slice(-16);
  results = [];
  waitingCards();
  $("versionsTitle").textContent =
    shape + " · " + format(km()) + (trail ? " · Trail" : "");
  const progress = $("progress");
  progress.textContent = trail
    ? "Looking for trails…"
    : "Checking nearby streets…";
  if (!versions.open) showGrid();
  const outlines = variations(samples, point, radius(), round, 4).map(
    (plan) => ({
      name: shape,
      points: freestyle(plan, km(), placement === 0),
      type: "Freestyle outline only. May cross obstacles.",
    }),
  );
  let missingData = false;
  if (mode === "Freestyle") {
    results = outlines;
  } else {
    let plans = [],
      nearTrail;
    if (placement > 1 || trail) {
      try {
        ({ plans, nearTrail } = await placements(
          samples,
          km(),
          point,
          radius(),
          AbortSignal.any([signal, AbortSignal.timeout(trail ? 12000 : 6000)]),
          round,
          trail,
        ));
      } catch {
        if (signal.aborted) return;
      }
    }
    if (signal.aborted) return;
    missingData = trail && !nearTrail;
    const maxAttempts = missingData ? 0 : 16;
    if (plans.length < maxAttempts)
      plans.push(...variations(samples, point, radius(), round, maxAttempts));
    const mixed = [];
    let failures = 0;
    for (let i = 0; i < maxAttempts && results.length < 4; i++) {
      const plan = plans[i];
      progress.textContent =
        results.length + " of 4 ready · Checking route " + (i + 1);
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
        if (signal.aborted) return;
        failures = 0;
        if (!candidate) continue;
        const share = trail ? trailShare(candidate.points, nearTrail) : 0;
        if (trail && share < 0.1) continue;
        if (!candidate.valid) {
          const scale = (plan.scale * km()) / length(candidate.points);
          if (
            !plan.refined &&
            candidate.score < (trail ? 0.095 : 0.055) &&
            scale > 0.6 &&
            scale < (trail ? 1.12 : 1) &&
            Math.abs(scale - plan.scale) > 0.07
          )
            plans.splice(i + 1, 0, { ...plan, scale, refined: true });
          continue;
        }
        if (
          !distinct(
            candidate.points,
            [...previous, ...results.map((r) => r.points)],
            km(),
          )
        )
          continue;
        const match = {
          name: shape,
          points: candidate.points,
          target,
          type: trail
            ? "~" + Math.round(share * 100) + "% trail · Estimated"
            : "Walking route",
          trailPercent: trail ? Math.round(share * 100) : undefined,
        };
        if (trail && share < 0.3) {
          mixed.push(match);
          continue;
        }
        results.push(match);
        renderResults();
      } catch {
        if (signal.aborted) return;
        if (++failures >= 3) {
          missingData = true;
          break;
        }
      }
    }
    for (const option of mixed.sort(
      (a, b) => b.trailPercent - a.trailPercent,
    )) {
      if (results.length === 4) break;
      if (
        distinct(
          option.points,
          results.map((r) => r.points),
          km(),
        )
      )
        results.push(option);
    }
  }
  if (signal.aborted) return;
  job = null;
  renderResults();
  grid.classList.remove("busy");
  progress.textContent = trail
    ? results.length + " of 4 routes · Estimated trail share"
    : mode === "Urban"
      ? results.length + " of 4 walking routes found"
      : "4 freestyle outlines · May cross obstacles";
  for (let i = results.length; i < 4; i++) {
    const waiting = grid.children[i].firstChild;
    waiting.lastChild.textContent = missingData
      ? "Route data unavailable. Try again."
      : trail
        ? "No trail match. Try a pin near trails."
        : "No close walking match";
    button(waiting, "Preview freestyle", () => {
      versions.close();
      show(outlines[i]);
    });
  }
}
function fit() {
  const bottom = document.querySelector("aside").getBoundingClientRect();
  map.fitBounds(track.getBounds(), {
    paddingTopLeft: mobile() ? [30, 75] : [bottom.right + 45, 100],
    paddingBottomRight: mobile()
      ? [45, innerHeight - bottom.top + 32]
      : [90, 60],
    animate: false,
  });
}
function show(data) {
  route = data;
  pin.remove();
  track = drawTrack(map, route);
  $("back").lastChild.textContent = grid.children.length ? "Results" : "Edit";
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
      color: "#ff9860",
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
function edit(recenter = true, keepGrid = false) {
  if (!keepGrid) cancel();
  if (!route) return;
  map.removeLayer(track);
  route = null;
  pin.addTo(map);
  $("result").hidden = true;
  for (const id of ["options", "palette", "panel"]) $(id).hidden = false;
  if (recenter) center();
}
$("back").onclick = () => {
  if (!grid.children.length) return edit();
  edit(true, true);
  showGrid();
};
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
