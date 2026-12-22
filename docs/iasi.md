# Iași outings

The Iași entry in `gems/index.json` points to `walk/iasi-outings.json` via the optional
`guide` field. Keep this file separate from the automatic walk analysis. The five
original clusters in `walk/iasi-romania.json` keep their published order and the
nine additional places have stable, descriptive IDs. Keep existing IDs and append
businesses to the end of the list so shared links and bookmarks keep working.
Update the three aliases of `gems/iasi-romania.json` and the index count together.

## Updating the walks

The 22 December 2026 edition uses [OpenStreetMap](https://www.openstreetmap.org/copyright)
data, © OpenStreetMap contributors, under the [ODbL](https://opendatacommons.org/licenses/odbl/1-0/).
The JSON contains geometry and source links. For Piața Unirii, follow the outer ways
of relation 3406975. For the botanical garden, keep the entrance at Dumbrava Roșie 7
(node 12672889793) and check the [university's visitor information](https://botanica.uaic.ro/).
The two play areas at Ciric are ways 184946627 and 184946635. The path follows
the shore. It ends at the southern play area.

For each outing, the points in `steps` follow the walking path in order.
The coordinates are [latitude, longitude] in this app. For changes, route the
ordered stops with the [OSRM foot profile](https://routing.openstreetmap.de/)
run by FOSSGIS, respecting its usage policy. OSRM takes longitude first.
Use full GeoJSON geometry, reverse the coordinate pairs for `path` and the
snapped waypoints for `step.point`. Store each incoming leg in `meters` and
`seconds`. The top-level `distance` (metres) and `duration` (seconds) cover
walking one way. Add the suggested `pause` minutes at each stop and round to
five minutes for `minutes`. Check each segment on the map. A route calculation
does not establish accessibility, opening times or safety.

The app displays the saved paths without calling a routing server on every visit.
Google Maps may choose a different path between the same stops. The restaurant
and shop notes link to the original reporting. Confirm present-day opening hours
and owner involvement before making any claim about either.

## Checking changes

Run `node test/guide.mjs` and `node test/calibrate.js`. Serve the project over
HTTP on port 8347 and run `node test/browser.cjs` with Playwright available.
Use `PF_URL` for another base URL and `PF_CAPTURES` for screenshots.
The browser suite checks the four routes, their directions, saved places,
reanalysis, the original links and fallback when the guide file is unavailable.
