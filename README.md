# Route Ink

[Open the route planner](https://richard-better.github.io/route-ink/)

Draw GPS art with your feet. Pick a shape or trace your own, set a target distance, and compare up to four routes. Open a result to compare it with the original outline, save it in this browser, or download a GPX track.

- **Urban** matches the outline to walking routes.
- **Trail** favors mapped paths and tracks, allowing more deviation from the shape. Trail percentages estimate proximity to mapped trails. They do not verify surface, access, or conditions.
- **Freestyle** places the exact outline on the map. It can cross roads, water, buildings, and private land. Review routes before heading out.

## Running locally

Use Node.js 24 and npm. Run `npm ci`, then `npm run dev`. Run `npm test` for the geometry and routing tests. `npm run build` produces a standalone HTML file in `dist`. Maps, place search, and walking routes need internet access.

Pushes to main run the tests and publish the build to GitHub Pages.

## Data and privacy

The app keeps saved routes in local storage. Photo tracing happens in the browser. The browser requests map data from OpenFreeMap or Esri, sends place queries to Photon, and sends route waypoints to the public walking router at routing.openstreetmap.de. Public services have limited capacity. Use your own infrastructure for high-volume deployments.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Vector maps by [OpenFreeMap](https://openfreemap.org/) and [OpenMapTiles](https://openmaptiles.org/), rendered with Leaflet and MapLibre GL JS.
