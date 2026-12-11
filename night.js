// Keep the provider's zoom rules and attribution.
const fills = {
  park: "#244a39",
  landcover_wood: "#26543c",
  landcover_grass: "#233f31",
  landuse_residential: "#313c3b",
  water: "#123d50",
  building: "#434d49",
  landcover_wetland: "#234541",
  landuse_pitch: "#345640",
  landuse_cemetery: "#294837",
};
function line(id) {
  if (id.startsWith("waterway")) return "#17465c";
  if (id.endsWith("casing")) return "#152020";
  if (id.includes("rail")) return "#46544f";
  if (id.includes("path")) return "#99a78a";
  if (id.includes("motorway")) return "#bba471";
  if (id.includes("trunk")) return "#998c6f";
  if (id.includes("secondary")) return "#76817b";
  if (id.startsWith("boundary")) return "#74837e";
  return "#566460";
}
export function nightStyle(_, style) {
  const layers = style.layers.filter(
    ({ id }) => !/(shield|one_way_arrow|3d|^poi|area_pattern)/.test(id),
  );
  for (const layer of layers) {
    const { id, type } = layer;
    const paint = (layer.paint ??= {});
    if (id.startsWith("label_city")) {
      layer.layout["text-anchor"] = "top";
      layer.layout["text-offset"] = [0, 1.35];
    }
    if (type === "background") paint["background-color"] = "#1c2a28";
    if (type === "fill") paint["fill-color"] = fills[id] ?? "#303f38";
    if (type === "line") paint["line-color"] = line(id);
    if (type === "symbol" && layer.layout?.["text-field"]) {
      paint["text-color"] = id.includes("water")
        ? "#87c6db"
        : id.includes("city")
          ? "#ffffff"
          : "#c0ccc4";
      paint["text-halo-color"] = "#15211e";
      paint["text-halo-width"] = 1.4;
    }
  }
  return { ...style, layers };
}
