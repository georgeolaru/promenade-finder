/* OpenMapTiles paint order. Keep the typography quiet under the guide's pins. */
async function drawAtlas(map) {
  const copyright = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
  try {
    const source = await fetch('https://tiles.openfreemap.org/planet', { signal: AbortSignal.timeout(6000) });
    const { tiles, maxzoom } = await source.json();
    if (!tiles[0].startsWith('https://tiles.openfreemap.org/')) throw Error('Tiles unavailable');
    const P = protomapsL;
    const paintRules = [],
      labelRules = [];
    const select = (classes) => (z, f) => !classes || classes.includes(f.props.class);
    function fill(dataLayer, color, classes, minzoom = 0) {
      paintRules.push({
        dataLayer,
        minzoom,
        filter: select(classes),
        symbolizer: new P.PolygonSymbolizer({ fill: color }),
      });
    }
    function line(dataLayer, color, widths, classes, minzoom = 0, dash) {
      const width = P.linear(widths);
      paintRules.push({
        dataLayer,
        minzoom,
        filter: select(classes),
        symbolizer: new P.LineSymbolizer({
          color,
          width,
          dash,
          dashColor: color,
          dashWidth: width,
          lineCap: 'round',
          lineJoin: 'round',
        }),
      });
    }
    fill('landcover', '#dce9c7', ['grass', 'farmland']);
    fill('landcover', '#b8d7b1', ['wood', 'forest', 'scrub']);
    fill('landuse', '#f1eee5', ['residential', 'commercial', 'retail']);
    fill('landuse', '#e6e5df', ['industrial', 'railway']);
    fill('landuse', '#cce2bf', [
      'cemetery',
      'allotments',
      'pitch',
      'recreation_ground',
      'garden',
      'village_green',
    ]);
    fill('park', '#b7dcb6', null, 10);
    fill('landcover', '#ffe6ab', ['sand', 'beach']);
    fill('water', '#9ed2e1');
    line(
      'waterway',
      '#9ed2e1',
      [
        [7, 1],
        [13, 3.8],
        [16, 8],
        [19, 19],
      ],
      ['river', 'canal']
    );
    line(
      'waterway',
      '#a8d7e3',
      [
        [12, 1],
        [17, 3],
      ],
      ['stream', 'ditch'],
      12
    );
    fill('building', '#e1dfd7', null, 15);
    line(
      'boundary',
      '#b9ac9f',
      [
        [4, 0.8],
        [10, 1.3],
      ],
      null,
      2,
      [5, 6]
    );
    line(
      'transportation',
      '#bdbbb2',
      [
        [10, 1],
        [16, 2.4],
      ],
      ['rail', 'transit'],
      10,
      [3, 3]
    );
    const roads = [
      [
        ['path', 'track'],
        13,
        [
          [13, 0.7],
          [16, 1.6],
          [19, 4],
        ],
      ],
      [
        ['service', 'minor', 'raceway'],
        11,
        [
          [11, 0.7],
          [13, 1.8],
          [15, 4],
          [18, 10],
          [19, 19],
        ],
      ],
      [
        ['tertiary', 'secondary'],
        9,
        [
          [9, 1],
          [13, 3.5],
          [15, 6],
          [18, 15],
          [19, 23],
        ],
      ],
      [
        ['primary', 'motorway', 'trunk'],
        5,
        [
          [5, 0.8],
          [10, 2],
          [13, 4.6],
          [15, 7],
          [18, 17],
          [19, 25],
        ],
      ],
    ];
    for (const [classes, min, widths] of roads) {
      if (min < 13)
        line(
          'transportation',
          min < 9 ? '#e2cab0' : '#dbd8cb',
          widths.map(([z, w]) => [z, w + 1.3]),
          classes,
          min
        );
      line('transportation', min < 9 ? '#ffe4ad' : '#fffefa', widths, classes, min);
    }
    function text(dataLayer, classes, minzoom, maxzoom, font, color, options = {}) {
      const Symbolizer =
        dataLayer === 'transportation_name' ? P.LineLabelSymbolizer : P.CenteredTextSymbolizer;
      labelRules.push({
        dataLayer,
        filter: select(classes),
        minzoom,
        maxzoom,
        symbolizer: new Symbolizer({
          labelProps: ['name:ro', 'name', 'name:latin'],
          font,
          fill: color,
          stroke: '#fffdf7',
          width: 2,
          repeatDistance: 360,
          ...options,
        }),
      });
    }
    text('place', ['country'], 2, 7, '700 14px DM Sans', '#78786d', { textTransform: 'uppercase' });
    text('place', ['city'], 5, 12, '700 16px DM Sans', '#56615b');
    text('place', ['town'], 8, 13, '650 13px DM Sans', '#53665e');
    text('place', ['village'], 11, 15, '600 12px DM Sans', '#748076');
    text(
      'place',
      ['suburb', 'quarter', 'neighbourhood'],
      12,
      16,
      (z) => (z <= 12 ? '570 10px DM Sans' : '650 12px DM Sans'),
      '#80887c',
      { textTransform: 'uppercase' }
    );
    text(
      'poi',
      ['park', 'garden', 'cemetery', 'attraction', 'museum', 'university', 'college'],
      14,
      19,
      '600 11px DM Sans',
      '#557a5e'
    );
    text(
      'transportation_name',
      ['primary', 'trunk', 'secondary', 'tertiary', 'motorway'],
      12,
      19,
      '550 11px DM Sans',
      '#817361'
    );
    text('transportation_name', ['minor', 'service', 'path'], 15, 19, '500 11px DM Sans', '#777972');
    text(
      'poi',
      ['cafe', 'restaurant', 'playground', 'bus', 'railway', 'theatre', 'stadium', 'library', 'shop'],
      16,
      19,
      '550 11px DM Sans',
      '#776e61'
    );
    const layer = P.leafletLayer({
      url: tiles[0],
      maxDataZoom: Number(maxzoom) || 14,
      paintRules,
      labelRules,
      tasks: [document.fonts.load('550 12px "DM Sans"')],
      backgroundColor: '#f6f3eb',
      devicePixelRatio: 2,
      attribution:
        '<a href="https://openfreemap.org/">OpenFreeMap</a> · <a href="https://openmaptiles.org/">OpenMapTiles</a> · ' +
        copyright,
    });
    layer.addTo(map);
    return tiles[0];
  } catch {
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: copyright,
    }).addTo(map);
  }
}

// OpenMapTiles generalizes paths and clips them at tile edges. A quick preview
// names real features, but deliberately gives no length, contour or safety verdict.
async function previewPlaces(source, place, signal) {
  const z = 14,
    size = 4096,
    origin = L.latLng(+place.lat, +place.lon),
    crs = L.CRS.EPSG3857;
  const tile = crs.latLngToPoint(origin, z).divideBy(256).floor();
  const maxMeters = /city|town/.test(place.addresstype) ? 3000 : 1400;
  const url = await source;
  signal.throwIfAborted();
  if (!url) throw Error('Harta vectorială nu este disponibilă.');
  const gateway = new protomapsL.ZxySource(url, false);
  const candidates = [],
    nearby = [];
  const jobs = Array.from({ length: 9 }, async (_, i) => {
    const x = tile.x + (i % 3) - 1,
      y = tile.y + Math.floor(i / 3) - 1;
    const layers = await gateway.get({ x, y, z }, size);
    for (const key of ['transportation_name', 'poi'])
      for (const f of layers.get(key) || []) {
        const p = f.props,
          road = key === 'transportation_name';
        const park = !road && p.class === 'park';
        const path = road && ['pedestrian', 'footway'].includes(p.subclass) && !p.layer;
        if (
          !park &&
          !path &&
          !['cafe', 'restaurant', 'playground', 'attraction', 'ice_cream', 'museum'].includes(p.class)
        )
          continue;
        const coords = f.geom[0],
          xy = coords[Math.floor(coords.length / 2)];
        if (!xy || xy.x < 0 || xy.x >= size || xy.y < 0 || xy.y >= size) continue;
        const ll = crs.pointToLatLng(L.point((x + xy.x / size) * 256, (y + xy.y / size) * 256), z);
        if (ll.distanceTo(origin) > maxMeters) continue;
        if (park || path) {
          if (!p.name || /trail|traseu|acces parcare|^parcare/i.test(p.name)) continue;
          candidates.push({ ll, label: p.name, park, pedestrian: p.subclass === 'pedestrian' });
        } else nearby.push({ ll, kind: p.class });
      }
  });
  await Promise.race([Promise.allSettled(jobs), new Promise((resolve) => setTimeout(resolve, 5600))]);
  signal.throwIfAborted();
  const filtered = [];
  for (const candidate of candidates) {
    const { ll, park, pedestrian, label } = candidate;
    const pois = nearby.filter((p) => p.ll.distanceTo(ll) < 180);
    const playgrounds = pois.filter((p) => p.kind === 'playground').length;
    const foodPlaces = pois.filter((p) => ['cafe', 'restaurant', 'ice_cream'].includes(p.kind)).length;
    const promenadeName = Promenade.KEYWORD_RE.test(label);
    if (!park && !pedestrian && !promenadeName && pois.length < 3) continue;
    const score =
      2 * Math.sqrt(pois.length) +
      (park ? 6 : pedestrian ? 5 : 0) +
      (playgrounds ? 3 : 0) +
      (promenadeName ? 6 : 0);
    filtered.push({
      label,
      center: [ll.lat, ll.lng],
      score,
      names: [label],
      hull: [],
      highlightWays: [],
      previewType: park ? 'Parc' : pedestrian ? 'Zonă pietonală' : 'Alee',
      evidence: {
        park,
        promenadeName,
        playgrounds,
        foodPlaces,
        pedestrianMeters: 0,
        parkPathMeters: 0,
        footpathMeters: 0,
        squares: [],
      },
    });
  }
  const areas = [];
  for (const a of filtered.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label))) {
    if (areas.some((b) => a.label === b.label || L.latLng(a.center).distanceTo(b.center) < 220)) continue;
    areas.push(a);
    if (areas.length === 5) break;
  }
  if (!areas.length) throw Error('Nu sunt repere suficiente pentru o previzualizare.');
  return { place, ts: Date.now(), result: { status: 'preview', areas } };
}
