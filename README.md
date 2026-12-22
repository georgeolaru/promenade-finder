# PromenadeFinder

Type any city, town or village — PromenadeFinder locates its **main promenade area(s)**:
the pedestrian streets, squares, waterfronts, boulevards and connected public spaces where
people are most likely to stroll, socialize and soak up the local atmosphere. Some places
genuinely have no promenade, and the app says so instead of inventing one.

## Run it

Serve this directory over HTTP so that the browser can read the local datasets and SVG icons.
There is no build step.

```sh
python3 -m http.server 8347 --bind 127.0.0.1
```

Open <http://127.0.0.1:8347/>. The Romanian guide starts in Iași. Search accepts names
without diacritics and multiple stops separated by semicolons. Links preserve the cities,
active stop, selected place and optional walk paired with a local café. Old `?p=` and `?q=`
links still work. Bookmarks and history live in this browser.

The site uses Leaflet and a custom vector map rendered with Protomaps Leaflet from
[OpenFreeMap](https://openfreemap.org/) OpenMapTiles data. Fonts, icons, scripts and
original SVG illustrations ship with the site. Internet access is needed for tiles and live
search. Only the optional research, second opinion and feedback controls use the agent.

### Verification

```sh
node test/guide.mjs
node test/greece-dataset-contract.mjs
node test/calibrate.js
# With Playwright, Chromium and WebKit installed and the HTTP server running
node test/browser.cjs
```

Set `PF_URL` to test another deployment and `PF_CAPTURES` to save browser screenshots.
The browser suite uses real map tiles and static guides, and intercepts geolocation,
geocoding, Overpass and feedback. No submissions are sent to the agent.

## How it works

The directory in `gems/index.json` resolves queries to the canonical files in `walk/` and
`gems/`. Romanian editorial summaries are in `gems/stories-ro.json`. Unmapped businesses
can be looked up on demand. Nearby breaks use straight-line distances and exclude
all pins marked as approximate.

For a new locality, the full analysis works as follows.

1. **Geocode** the locality with [Nominatim](https://nominatim.org) (admin boundary preferred;
   point + plausible-extent radius as fallback for villages/hamlets).
2. **Fetch** walkable/social features from the [Overpass API](https://overpass-api.de)
   (4 mirrors with automatic failover): pedestrian & living streets, named footways, public
   squares, beaches, piers, marinas, parks, cafés/restaurants/bars, fountains, attractions.
   Very large cities are clamped to the central ~10 km.
3. **Score** a 110 m grid (`promenade.js`): walkable length weighted by kind (pedestrian 3.0,
   pier 2.5, square 2.0, living 1.2, footpath 0.9, beach 0.4), multiplied by neighbor-aware
   café/restaurant density, with bonuses for waterfront, parks, and promenade-like names
   (promenade, esplanade, corso, faleza, lungomare, rambla, …). Café-only clusters get a weak
   score of their own — the village-corso signal. Hiking trails are excluded.
4. **Cluster** high-scoring cells (flood fill), rank areas, label them from their anchor
   streets and squares, and draw hulls + highlighted ways on the map.
5. **Verdict**: *strong* needs a high score **and** social proof (cafés, a square, waterfront,
   or a promenade name) — a long empty lane is not a promenade; *weak* = modest walkable spots;
   otherwise an honest *"no clear promenade found."*

If Overpass is slow, a preview reads up to nine zoom-14 OpenFreeMap tiles. It ranks named
parks and pedestrian features by nearby amenities and filters out close duplicates. This
preview is labelled, has no inferred dimensions, and expires after 24 hours. An explicit
refresh requests the full analysis and keeps the previous guide if all mirrors fail.
Published data for Agigea and Jurilovca only covers the central 1.1 km radius.

## Files

- `index.html` and `guide.css` — responsive guide and map controls
- `art.js`, `assets/` — original vector illustrations, vendor assets and licenses
- `atlas.js` — basemap style and preliminary search
- `app.js` — geocoding, Overpass fetch (mirror failover), Leaflet rendering
- `promenade.js` — pure analysis engine (also loadable from Node)
- `test/calibrate.js` — calibration harness against localities with known ground truth
  (`node test/calibrate.js`; caches Overpass responses in `test/cache/`)

## Calibration results

| Locality | Expectation | Result |
|---|---|---|
| Sibiu, RO | historic-center corso | ✅ strong: Piața Mare · Piața Mică (+ Str. N. Bălcescu) |
| Constanța, RO | seafront | ✅ strong: Piața Ovidiu · Faleza promenadă Cazino |
| Vama Veche, RO | beach village | ✅ strong: beachfront strip (bars & restaurants) |
| Rășinari, RO | village, none | ✅ "no clear promenade found" |

Data © OpenStreetMap contributors. Results reflect what's mapped in OSM; under-mapped
villages may show fewer features than reality.
