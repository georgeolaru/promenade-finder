/* Promenade Finder. Published guides and live analyses share the same views. */
(function () {
  'use strict';
  var OVERPASS_MIRRORS = [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://overpass.private.coffee/api/interpreter',
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  ];
  var MAX_SPAN_DEG = 0.09; // clamp huge cities to ~10 km around the centre
  var HKEY = 'pf_history_v1';

  // Local-knowledge agent (Mac mini). Advisory + live gems research.
  // On https the agent is reached through its Cloudflare tunnel; on the home
  // network the direct endpoints come first.
  var AGENT_TUNNEL = 'https://promenade-agent.manumanu.app';
  var AGENT_TOKEN = 'pf-7c1d9a4e2b8f4d61';
  var AGENT_ENDPOINTS = (function () {
    var eps = [];
    if (location.protocol !== 'https:') {
      if (location.hostname && location.hostname !== 'localhost') {
        eps.push('http://' + location.hostname + ':3041');
      }
      eps.push('http://localhost:3041', 'http://100.120.152.48:3041');
    }
    eps.push(AGENT_TUNNEL);
    return eps.filter(function (v, i, a) {
      return a.indexOf(v) === i;
    });
  })();

  var $ = function (id) {
    return document.getElementById(id);
  };
  var isMobile = function () {
    return window.matchMedia('(max-width: 760px)').matches;
  };
  var isTouch = window.matchMedia('(pointer: coarse)').matches;
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function shortName(place) {
    return String(place.display_name || '').split(',')[0];
  }
  function geocode(query, signal) {
    var url =
      'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=' + encodeURIComponent(query);
    return nominatim(url, { signal, headers: { Accept: 'application/json' } })
      .then(function (r) {
        if (!r.ok) throw new Error('Localizarea a eșuat (HTTP ' + r.status + ')');
        return r.json();
      })
      .then(function (list) {
        if (!list.length) throw new Error('Nu am găsit “' + query + '”. Adaugă și țara.');
        var LOCALITY = /^(city|town|village|municipality|hamlet|borough|suburb|quarter|neighbourhood)$/;
        var REGION = /^(county|state|region|province|district)$/;
        return (
          list.find(function (r) {
            return LOCALITY.test(r.addresstype || '') && r.osm_type === 'relation';
          }) ||
          list.find(function (r) {
            return LOCALITY.test(r.addresstype || '');
          }) ||
          list.find(function (r) {
            return (
              r.osm_type === 'relation' && r.category === 'boundary' && !REGION.test(r.addresstype || '')
            );
          }) ||
          list.find(function (r) {
            return (r.category === 'place' || r.category === 'boundary') && !REGION.test(r.addresstype || '');
          }) ||
          list[0]
        );
      });
  }

  function buildQuery(place) {
    var bb = place.boundingbox.map(Number); // [s, n, w, e]
    var s = bb[0],
      n = bb[1],
      w = bb[2],
      e = bb[3];
    var lat = Number(place.lat),
      lon = Number(place.lon);
    var clamped = false;
    if (n - s > MAX_SPAN_DEG) {
      s = lat - MAX_SPAN_DEG / 2;
      n = lat + MAX_SPAN_DEG / 2;
      clamped = true;
    }
    if (e - w > MAX_SPAN_DEG * 1.4) {
      w = lon - MAX_SPAN_DEG * 0.7;
      e = lon + MAX_SPAN_DEG * 0.7;
      clamped = true;
    }
    var bbox = [s, w, n, e].join(',');
    // area filter only for relations — ways often have no Overpass area object
    var areaFilter = place.osm_type === 'relation' ? 'area(' + (3600000000 + place.osm_id) + ')->.a;' : '';
    var inArea = areaFilter ? '(area.a)' : '';
    var q =
      '[out:json][timeout:90][bbox:' +
      bbox +
      '];\n' +
      areaFilter +
      '(\n' +
      '  way["highway"~"^(pedestrian|living_street)$"]' +
      inArea +
      ';\n' +
      '  way["highway"~"^(footway|path)$"]["name"]' +
      inArea +
      ';\n' +
      '  way["place"="square"]' +
      inArea +
      ';\n' +
      '  node["place"="square"]' +
      inArea +
      ';\n' +
      '  way["natural"="beach"]' +
      inArea +
      ';\n' +
      '  way["man_made"="pier"]' +
      inArea +
      ';\n' +
      '  way["leisure"~"^(marina|park|garden|water_park|beach_resort|swimming_area|recreation_ground)$"]' +
      inArea +
      ';\n' +
      '  way["landuse"="recreation_ground"]' +
      inArea +
      ';\n' +
      ');\nout tags geom;\n' +
      'way["leisure"~"^(park|garden|water_park|beach_resort|recreation_ground)$"]' +
      inArea +
      ';\n' +
      'map_to_area ->.parkareas;\n' +
      'way["highway"~"^(footway|path)$"](area.parkareas);\n' +
      'out tags geom;\n(\n' +
      '  rel["type"="multipolygon"]["place"="square"]["name"]' +
      inArea +
      ';\n' +
      '  node["amenity"~"^(cafe|restaurant|bar|pub|ice_cream|biergarten|fast_food)$"]' +
      inArea +
      ';\n' +
      '  way["amenity"~"^(cafe|restaurant|bar|pub|ice_cream|biergarten|fast_food)$"]' +
      inArea +
      ';\n' +
      '  node["amenity"="fountain"]' +
      inArea +
      ';\n' +
      '  node["leisure"="bandstand"]' +
      inArea +
      ';\n' +
      '  node["leisure"="playground"]' +
      inArea +
      ';\n' +
      '  way["leisure"="playground"]' +
      inArea +
      ';\n' +
      '  node["amenity"~"^(bench|drinking_water)$"]' +
      inArea +
      ';\n' +
      '  node["tourism"~"^(attraction|artwork|viewpoint)$"]' +
      inArea +
      ';\n' +
      ');\nout tags center;';
    return { query: q, clamped: clamped, analyzeOpts: analyzeOpts(place) };
  }

  function analyzeOpts(place) {
    if (place.osm_type === 'relation') return {};
    var t = place.addresstype || place.type || '';
    var maxKm = /hamlet|isolated_dwelling/.test(t)
      ? 1.2
      : /village|suburb|quarter|neighbourhood/.test(t)
        ? 2.0
        : /town/.test(t)
          ? 3.5
          : 5.0;
    return { center: [Number(place.lat), Number(place.lon)], maxKm: maxKm };
  }

  function fetchSuggestions(placeQuery, endpointIndex) {
    endpointIndex = endpointIndex || 0;
    if (endpointIndex >= AGENT_ENDPOINTS.length) return Promise.resolve(null);
    var controller = new AbortController();
    var timer = setTimeout(function () {
      controller.abort();
    }, 180000);
    return fetch(
      AGENT_ENDPOINTS[endpointIndex] +
        '/suggest?k=' +
        AGENT_TOKEN +
        '&place=' +
        encodeURIComponent(placeQuery),
      { signal: controller.signal }
    )
      .then(function (r) {
        clearTimeout(timer);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(function (d) {
        return d && Array.isArray(d.areas) ? d.areas : null;
      })
      .catch(function () {
        clearTimeout(timer);
        return fetchSuggestions(placeQuery, endpointIndex + 1);
      });
  }

  function normTokens(s) {
    return String(s)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9 ]+/g, ' ')
      .split(/\s+/)
      .filter(function (t) {
        return (
          t.length > 3 &&
          [
            'parcul',
            'parc',
            'park',
            'strada',
            'street',
            'piata',
            'square',
            'aleea',
            'bulevardul',
            'boulevard',
            'central',
            'zona',
            'area',
            'promenade',
            'promenada',
          ].indexOf(t) === -1
        );
      });
  }

  // live research is async server-side (202 + polling) — Cloudflare cuts long requests
  function fetchLiveGems(placeQuery, onProgress) {
    var started = Date.now();
    function askOnce(endpointIndex) {
      endpointIndex = endpointIndex || 0;
      if (endpointIndex >= AGENT_ENDPOINTS.length) return Promise.reject(new Error('agent unreachable'));
      var controller = new AbortController();
      var timer = setTimeout(function () {
        controller.abort();
      }, 90000);
      return fetch(
        AGENT_ENDPOINTS[endpointIndex] +
          '/gems?k=' +
          AGENT_TOKEN +
          '&place=' +
          encodeURIComponent(placeQuery),
        { signal: controller.signal }
      )
        .then(function (r) {
          clearTimeout(timer);
          if (r.status === 202) return { running: true };
          if (r.status === 429) throw new Error('research limit reached — try again in a while');
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.json();
        })
        .catch(function (err) {
          clearTimeout(timer);
          if (err.message.indexOf('limit') !== -1) throw err;
          if (endpointIndex + 1 < AGENT_ENDPOINTS.length) return askOnce(endpointIndex + 1);
          throw err;
        });
    }
    function loop() {
      return askOnce(0).then(function (d) {
        if (d && Array.isArray(d.places)) return d.places;
        if (Date.now() - started > 480000) throw new Error('research timed out');
        if (onProgress) onProgress(Math.round((Date.now() - started) / 60000));
        return new Promise(function (resolve) {
          setTimeout(resolve, 20000);
        }).then(loop);
      });
    }
    return loop();
  }

  // ---------- feedback (recorded on the mini, analyzed to improve the system) ----------

  var FBQ_KEY = 'pf_feedback_queue_v1';

  function postFeedback(entry, endpointIndex) {
    endpointIndex = endpointIndex || 0;
    if (endpointIndex >= AGENT_ENDPOINTS.length) return Promise.reject(new Error('unreachable'));
    // text/plain body avoids a CORS preflight
    return fetch(AGENT_ENDPOINTS[endpointIndex] + '/feedback?k=' + AGENT_TOKEN, {
      method: 'POST',
      body: JSON.stringify(entry),
      headers: { 'Content-Type': 'text/plain' },
    })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return true;
      })
      .catch(function () {
        return postFeedback(entry, endpointIndex + 1);
      });
  }

  function queueFeedback(entry) {
    try {
      var q = JSON.parse(localStorage.getItem(FBQ_KEY)) || [];
      q.push(entry);
      localStorage.setItem(FBQ_KEY, JSON.stringify(q.slice(-50)));
    } catch (e) {
      /* full/unavailable */
    }
  }

  function flushFeedbackQueue() {
    var q;
    try {
      q = JSON.parse(localStorage.getItem(FBQ_KEY)) || [];
    } catch (e) {
      q = [];
    }
    if (!q.length) return;
    postFeedback(q[0])
      .then(function () {
        q.shift();
        localStorage.setItem(FBQ_KEY, JSON.stringify(q));
        flushFeedbackQueue();
      })
      .catch(function () {
        /* still offline — keep queued */
      });
  }

  const version = '261222b';
  const BMKEY = 'pf_bookmarks_v1';
  const $panel = $('panel-content');
  const esc = escapeHtml;
  const icon = (key) =>
    `<svg class="symbol" aria-hidden="true"><use href="assets/icons.svg?v=${version}#${key}"/></svg>`;
  document
    .querySelectorAll('[data-icon]')
    .forEach((el) => el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon)));
  const control = (key, title, action, attrs = '') =>
    `<button type="button" class="icon" title="${esc(title)}" aria-label="${esc(title)}" data-action="${action}" ${attrs}>${icon(key)}</button>`;
  const fold = (s) =>
    String(s)
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[^\p{L}\d]+/gu, ' ')
      .trim();
  const meters = (n) =>
    n >= 1000 ? (n / 1000).toLocaleString('ro', { maximumFractionDigits: 1 }) + ' km' : Math.round(n) + ' m';
  const date = (ts) =>
    new Date(ts).toLocaleDateString('ro', { year: 'numeric', month: 'short', day: 'numeric' });
  const distance = (a, b) => L.latLng(a).distanceTo(b);
  let stories = {},
    parentWalk = null,
    parentRoute = null,
    listOffset = 0;
  const seasideNotes = [
    'Plajă cu nisip, apă mică și porțiuni amenajate. Verifică starea sectorului în care vrei să mergi.',
    'Pe coasta de vest e mai liniște și sunt mai puține amenajări. Verifică la fața locului cât de repede se adâncește apa.',
    'Spre Agios Mamas, ghidul oficial descrie un țărm nisipos de 3,5 km, cu apă mică și porțiuni libere sau amenajate.',
    'Pe porțiunea de la nord de canal sunt localuri în apropiere. Un ghid local menționează o intrare mai lină în apă decât în centru.',
    'Un loc de joacă și puțină verdeață pentru o pauză scurtă cu căruciorul. Ține copiii aproape lângă canal și șosea.',
  ];
  const foodTypes = {
    cafe: 'Cafenea',
    restaurant: 'Restaurant',
    bistro: 'Bistrou',
    bar: 'Bar',
    bakery: 'Brutărie',
    winery: 'Cramă',
    pizzeria: 'Pizzerie',
    ice_cream: 'Gelaterie',
    pastry: 'Cofetărie',
  };
  const foodIcon = (t) =>
    ({
      cafe: 'coffee',
      bar: 'glass',
      winery: 'glass',
      bakery: 'bread',
      pastry: 'bread',
      ice_cream: 'gelato',
    })[t] || 'food';
  const translations = {
    'Walkable area': 'Zonă de plimbare',
    'Waterfront / beach strip': 'Pe malul apei',
    'Café & restaurant cluster': 'Zona cafenelelor',
    'Beachfront strip (bars & restaurants)': 'Pe plajă, lângă terase',
  };
  let catalogue = [],
    trip = [],
    current,
    selected,
    filter = '',
    tab = 'walk',
    mode = 'guide',
    region = '';
  let layers = { walk: true, eat: true },
    bookmarks = read(BMKEY),
    job,
    noticeTimer,
    lastRequest = 0;
  let suggestions = [],
    highlight = -1;
  const map = L.map('map', {
    zoomControl: false,
    minZoom: 2,
    maxZoom: 19,
    zoomSnap: 0.25,
    zoomAnimation: false,
    fadeAnimation: false,
  });
  map.attributionControl.setPrefix(false);
  const marks = L.featureGroup().addTo(map);
  const pins = new Map();
  const atlas = drawAtlas(map);
  function read(key) {
    try {
      const data = JSON.parse(localStorage.getItem(key));
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  }
  function store(key, items) {
    try {
      localStorage.setItem(key, JSON.stringify(items));
      return true;
    } catch {
      return false;
    }
  }
  function notice(message = '', busy = false) {
    clearTimeout(noticeTimer);
    $('notice').hidden = !message;
    $('notice').classList.toggle('busy', busy);
    $('status').textContent = message;
    $('cancel').title = busy ? 'Oprește căutarea' : 'Închide';
    if (message && !busy) noticeTimer = setTimeout(() => notice(), 5500);
  }
  function entries() {
    const rows = catalogue.map((r) => ({
      ...r,
      query: r.query || r.label + ', Romania',
      staticSlug: r.slug,
      country: r.slug.endsWith('-greece') ? 'Grecia' : 'România',
    }));
    for (const h of read(HKEY)) {
      if (!h?.place || !h.result) continue;
      const label = shortName(h.place);
      const entry = rows.find(
        (r) => distance([r.lat, r.lon], [+h.place.lat, +h.place.lon]) < 2000 && fold(label) === fold(r.label)
      );
      if (entry) entry.visited = h.ts;
      else
        rows.push({
          label,
          query: h.q,
          lat: +h.place.lat,
          lon: +h.place.lon,
          visited: h.ts,
          country: h.place.display_name.split(',').pop().trim(),
        });
    }
    return rows.sort((a, b) => a.label.localeCompare(b.label, 'ro'));
  }
  function match(query) {
    const q = fold(query);
    return entries().find((r) =>
      [r.query, r.label, r.slug, r.label + ' ' + r.country].some((k) => k && fold(k) === q)
    );
  }
  function cache(loc) {
    const history = read(HKEY).filter((h) => fold(h.q) !== fold(loc.query));
    history.unshift({ q: loc.query, ts: loc.ts, place: loc.place, clamped: loc.clamped, result: loc.result });
    history.splice(30);
    while (history.length > 1 && !store(HKEY, history)) history.pop();
    if (history.length === 1) store(HKEY, history);
  }
  // Serialize all Nominatim lookups, including reverse geocoding. Autocomplete is local.
  let requestLine = Promise.resolve();
  function nominatim(url, opts = {}) {
    const request = requestLine.then(async () => {
      await new Promise((resolve) => setTimeout(resolve, Math.max(0, lastRequest + 1100 - Date.now())));
      opts.signal?.throwIfAborted();
      lastRequest = Date.now();
      return fetch(url, {
        ...opts,
        signal: AbortSignal.any([AbortSignal.timeout(15000), ...(opts.signal ? [opts.signal] : [])]),
      });
    });
    requestLine = request.catch(() => {});
    return request;
  }
  async function live(query, row, signal, refresh) {
    const place = await geocode(query, signal);
    if (row && distance([row.lat, row.lon], [+place.lat, +place.lon]) > 10000)
      throw Error('Rezultatul e în altă localitate. Încearcă și numele județului.');
    if (refresh) return fullAnalysis(place, row, signal);
    const controller = new AbortController();
    const combined = AbortSignal.any([signal, controller.signal]);
    // A slow mirror must not block a quick guide. A manual refresh always
    // requests full data and leaves the previous guide intact on failure.
    const preview = async () => {
      await new Promise((resolve) => setTimeout(resolve, 2800));
      combined.throwIfAborted();
      return previewPlaces(atlas, place, combined);
    };
    try {
      return await Promise.any([fullAnalysis(place, row, combined), preview()]);
    } catch (error) {
      throw error.errors[0];
    } finally {
      controller.abort();
    }
  }
  async function fullAnalysis(place, row, signal) {
    const { query: q, clamped, analyzeOpts: opts } = buildQuery(place);
    if (row?.screeningRadiusKm)
      Object.assign(opts, { center: [row.lat, row.lon], maxKm: row.screeningRadiusKm });
    for (const [i, url] of OVERPASS_MIRRORS.entries()) {
      signal.throwIfAborted();
      notice((i ? 'Încerc o altă sursă' : 'Caut alei și piețe') + ' · ' + shortName(place) + '…', true);
      try {
        const response = await fetch(url, {
          method: 'POST',
          body: new URLSearchParams({ data: q }),
          signal: AbortSignal.any([signal, AbortSignal.timeout(27000)]),
        });
        if (!response.ok) continue;
        const data = await response.json();
        if (data.remark || !Array.isArray(data.elements)) continue;
        const { status, areas } = Promenade.analyze(data.elements, opts);
        return { place, clamped, result: { status, areas }, ts: Date.now() };
      } catch {
        signal.throwIfAborted();
      }
    }
    throw Error('Overpass nu răspunde acum. Încearcă din nou în câteva minute.');
  }
  async function dataset(path, signal) {
    const response = await fetch(path + '.json?v=' + version, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
    });
    if (!response.ok) throw Error('Datele nu sunt disponibile.');
    return response.json();
  }
  function mergeAreas(loc, published) {
    const included = (a) => Promenade.includeArea(a, loc.center);
    const fresh = loc.result.areas.filter(included);
    if (!loc.guide) return fresh;

    // Refresh the matching geometry without changing published ids or dropping
    // stops just because a live analysis only returns the top five clusters.
    const areas = (published?.result.areas || []).filter(included).map((base) => {
      const first = base.label.split(' · ')[0];
      const index = fresh.findIndex(
        (a) => a.label.split(' · ')[0] === first && distance(a.center, base.center) < 350
      );
      if (index < 0) return base;
      return { ...fresh.splice(index, 1)[0], label: base.label };
    });
    for (const extra of loc.guide.areas) {
      const names = [extra.label, ...(extra.aliases || [])].map(fold);
      const same = (a) =>
        names.includes(fold(a.label.split(' · ')[0])) && distance(a.center, extra.center) < 350;
      const kind = extra.evidence.park ? 'park' : extra.evidence.squares ? 'square' : 'path';
      const area = {
        ...extra,
        names: [extra.label],
        hull: [],
        evidence: { squares: [], ...extra.evidence },
        highlightWays: extra.shape ? [{ kind, coords: extra.shape }] : [],
      };
      const index = areas.findIndex(same);
      if (index < 0) areas.push(area);
      else areas[index] = area;
      const duplicate = fresh.findIndex(same);
      if (duplicate >= 0) fresh.splice(duplicate, 1);
    }
    return areas.concat(fresh);
  }
  async function load(query, refresh, signal) {
    const row = match(query);
    query = row?.query || query;
    const slug = row?.staticSlug;
    const key = slug || fold(query);
    const previous = trip.find((l) => l.key === key);
    if (!refresh && previous) return previous;
    const history = read(HKEY).find((h) => h?.result && fold(h.q) === fold(query));
    let data, gems, guide;
    if (slug) {
      [data, gems, guide] = await Promise.all([
        dataset('walk/' + slug, signal).catch(() => null),
        dataset('gems/' + slug, signal).catch(() => null),
        row.guide ? dataset('walk/' + row.guide, signal).catch(() => previous?.guide) : null,
      ]);
      signal.throwIfAborted();
    }
    const published = data;
    const freshHistory =
      history && (history.result.status !== 'preview' || Date.now() - history.ts < 86400000);
    if (freshHistory && (!data || history.ts > Date.parse(data.generatedAt))) data = history;
    if (refresh || !data) {
      if (!refresh && gems) {
        data = {
          place: { display_name: row.label + ', ' + row.country, lat: row.lat, lon: row.lon },
          result: { status: 'missing', areas: [] },
        };
      } else {
        data = await live(query, row, signal, refresh);
        cache({ ...data, query });
      }
    }
    const loc = {
      ...data,
      key,
      query,
      slug,
      label: row?.label || shortName(data.place),
      country: row?.country || data.place.display_name.split(',').pop().trim(),
      center: [+data.place.lat, +data.place.lon],
      guide,
      gems: gems?.unresearched ? null : (gems?.places ?? previous?.gems ?? null),
    };
    const areas = mergeAreas(loc, published);
    loc.walks = areas.map((area, i) => {
      const curated = published?.result.areas.find((a) => a.note && distance(a.center, area.center) < 200);
      if (curated && slug === 'nea-potidea-greece') {
        area = {
          ...area,
          note: seasideNotes[published.result.areas.indexOf(curated)] || curated.note,
          sources: curated.sources,
          alert:
            curated.alert &&
            '7 august 2026 · Un vizitator a semnalat alge uscate, gunoi și scaieți pe porțiunile libere. Au existat sesizări și în 2024–2025. Verifică starea actuală a plajei.',
        };
      }
      const { evidence: e } = area;
      const length = (e.pedestrianMeters || 0) + (e.parkPathMeters || 0) + (e.footpathMeters || 0);
      const label = (curated?.label || translations[area.label] || area.label).replace(
        /^Parcare · | · Parcare$/g,
        ''
      );
      const ia = slug === 'iasi-romania';
      const title =
        ia && label.startsWith('Esplanada Nicolina')
          ? 'Esplanada Nicolina'
          : label.split(' · ')[0].replace(/^Ștrandul Tineretului Piatra-Neamț$/, 'Ștrandul Tineretului');
      const art =
        ia && /Palas/.test(label)
          ? 'palace'
          : ia && /Nicolina/.test(label)
            ? 'promenade'
            : /Ștrand/.test(title)
              ? 'sea'
              : /^Piața/.test(title)
                ? 'square'
                : e.waterfront
                  ? 'sea'
                  : e.squares.length
                    ? 'square'
                    : e.playgrounds
                      ? 'garden'
                      : e.park
                        ? 'park'
                        : 'promenade';
      return {
        id: area.id || 'w' + i,
        kind: 'walk',
        label,
        title,
        art: area.art || art,
        point: area.center,
        rank: i + 1,
        area,
        e,
        length,
        kids:
          area.kids ||
          e.playgrounds > 0 ||
          (length >= 300 && (e.furniture >= 5 || (e.park && length >= 500))),
      };
    });
    loc.routes = (guide?.routes || []).map((r, i) => ({
      ...r,
      kind: 'route',
      label: r.title,
      rank: i + 1,
      point: r.steps[0].point,
    }));
    prepareFood(loc);
    return loc;
  }
  function prepareFood(loc) {
    loc.food = (loc.gems || []).map((p, i) => {
      const center = p.lat && p.lon && [+p.lat, +p.lon];
      const point = center && distance(center, loc.center) < 10000 ? center : null;
      const cafe = p.type === 'cafe' || p.type === 'bakery';
      return {
        id: 'e' + i,
        kind: 'eat',
        p,
        title: p.name,
        label: p.name,
        point,
        cafe,
        art: p.type === 'ice_cream' ? 'gelato' : cafe ? 'cafe' : 'food',
      };
    });
    for (const w of loc.walks) {
      w.nearby = loc.food
        .filter((g) => g.point && !g.p.approx)
        .map((g) => ({ g, d: distance(w.point, g.point) }))
        .filter((item) => item.d <= 900)
        .sort((a, b) => a.d - b.d);
    }
  }
  function all(loc = current) {
    return [...loc.walks, ...loc.food, ...loc.routes];
  }
  function listFor(view) {
    return view === 'route' ? current.routes : view === 'walk' ? current.walks : current.food;
  }
  function relatedPlace(name) {
    return name && [...current.walks, ...current.food].find((w) => w.id === name || w.title === name);
  }
  function onRoute(r, w) {
    return relatedPlace(r.extra) === w || r.steps.some((step) => relatedPlace(step.place) === w);
  }
  function criteria() {
    if (tab === 'route')
      return [
        ['timer', 'Sub o oră', (r) => r.minutes < 60],
        ['play', 'Cu joacă', (r) => r.kids],
        ['city', 'În centru', (r) => r.central],
      ];
    return tab === 'walk'
      ? [
          ['play', 'Loc de joacă', (w) => w.e.playgrounds > 0],
          ['walk', 'Pietonale', (w) => w.e.pedestrianMeters >= 300],
          ['coffee', 'Cafea aproape', (w) => w.nearby.some((x) => x.g.cafe)],
          ['park', 'În parc', (w) => w.e.park],
          ['water', 'Pe mal', (w) => w.e.waterfront],
          ['baby', 'Cu copii', (w) => w.kids],
        ]
      : [
          ['coffee', 'Cafenele', (g) => g.cafe],
          ['gelato', 'Dulce', (g) => ['ice_cream', 'pastry'].includes(g.p.type)],
          ['food', 'De mâncat', (g) => !g.cafe && g.p.type !== 'bar'],
          ['pin', 'Pe hartă', (g) => g.point],
        ];
  }
  function items() {
    const list = listFor(tab);
    const test = criteria().find((c) => c[0] === filter)?.[2];
    return test ? list.filter(test) : list;
  }
  function updateUrl() {
    const u = new URL(location.href);
    u.search = '';
    if (trip.length) u.searchParams.set('p', trip.map((l) => l.query).join('|'));
    if (trip.length > 1) u.searchParams.set('city', trip.indexOf(current));
    if (tab === 'eat' || (tab === 'walk' && current?.routes.length) || (tab === 'route' && trip.length > 1))
      u.searchParams.set('view', tab);
    if (selected) u.searchParams.set('item', selected.id);
    if (parentWalk || parentRoute) u.searchParams.set('from', (parentWalk || parentRoute).id);
    history.replaceState(null, '', u);
  }
  function stop() {
    job?.abort();
    job = null;
    notice();
  }
  async function search(queries, opts = {}) {
    stop();
    const parts = queries.map((s) => s.trim()).filter(Boolean);
    if (!parts.length) {
      if (!current) browse('explore');
      return;
    }
    $('q').value = '';
    closeSearch();
    $('q').blur();
    const { signal } = (job = new AbortController());
    const misses = [],
      found = [];
    for (const q of parts.slice(0, 12)) {
      notice(
        'Caut ' +
          q +
          '…' +
          (parts.length > 1 ? ' (' + (found.length + misses.length + 1) + '/' + parts.length + ')' : ''),
        true
      );
      try {
        const loc = await load(q, opts.refresh, signal);
        if (signal.aborted) return;
        if (!found.some((l) => l.key === loc.key)) found.push(loc);
      } catch (e) {
        if (signal.aborted) return;
        misses.push(
          e.name === 'TypeError' || e.name === 'TimeoutError'
            ? 'Nu pot încărca ' + q + '. Verifică internetul.'
            : e.message
        );
      }
    }
    job = null;
    notice();
    if (found.length) {
      if (opts.refresh || opts.add) {
        for (const loc of found) {
          const index = trip.findIndex((l) => l.key === loc.key);
          if (index >= 0) trip[index] = loc;
          else trip.push(loc);
        }
      } else trip = found;
      activate(found[Number(opts.city)] || found[0], opts.view, opts.item, opts.from);
    } else if (!current) browse('explore');
    if (misses.length) notice(misses.join(' '));
    else if (parts.length > 12) notice('Am încărcat primele 12 opriri.');
  }
  function activate(loc, view, id, from) {
    current = loc;
    parentWalk = null;
    listOffset = 0;
    region = filter = '';
    mode = 'guide';
    selected = id ? all().find((w) => w.id === id) : null;
    if (selected?.p && from) parentWalk = loc.walks.find((w) => w.id === from);
    parentRoute = selected && from ? loc.routes.find((r) => r.id === from && onRoute(r, selected)) : null;
    const preferred =
      view === 'walk' || view === 'eat'
        ? view
        : loc.routes.length && (trip.length === 1 || view === 'route')
          ? 'route'
          : !loc.walks.length && loc.food.length
            ? 'eat'
            : 'walk';
    tab = selected?.kind || preferred;
    if (tab !== 'route') layers[tab] = true;
    sheet('half');
    render();
    updateUrl();
  }
  function choose(item) {
    if (!selected) listOffset = $panel.scrollTop;
    parentRoute = selected?.kind === 'route' && onRoute(selected, item) ? selected : null;
    parentWalk = selected?.area && item.p ? selected : null;
    if (item.kind !== tab) filter = '';
    selected = item;
    tab = item.kind;
    if (tab !== 'route') layers[tab] = true;
    mode = 'guide';
    if (!items().includes(item)) filter = '';
    sheet('half');
    render();
    updateUrl();
  }
  function back() {
    if (mode !== 'guide' && current) mode = 'guide';
    else if (parentRoute) {
      selected = parentRoute;
      parentRoute = null;
      tab = 'route';
    } else if (parentWalk) {
      selected = parentWalk;
      parentWalk = null;
      tab = 'walk';
      layers.walk = true;
    } else if (selected) selected = null;
    else if (mode === 'saved') mode = 'explore';
    else return;
    sheet('half');
    render();
    updateUrl();
    if (mode === 'guide' && !selected) $panel.scrollTop = listOffset;
  }

  // Guide, saved places and directory
  function empty(title, body, extra = '') {
    return `<div class="empty">${icon('compass')}<h3>${title}</h3><p>${body}</p>${extra}</div>`;
  }
  function bookmarkKey(loc, item) {
    return loc.key + '|' + item.kind + '|' + item.label + '|' + item.id;
  }
  function saveButton(item) {
    const active = bookmarks.some((b) => b.key === bookmarkKey(current, item));
    return control(
      'bookmark',
      (active ? 'Elimină din salvate' : 'Salvează') + ' · ' + item.title,
      'save',
      `aria-pressed="${active}" data-item="${item.id}"`
    );
  }
  function toggleSaved(item) {
    const key = bookmarkKey(current, item);
    if (bookmarks.some((b) => b.key === key)) removeSaved(key);
    else {
      const entry = {
        key,
        title: item.title,
        point: item.point,
        kind: item.kind,
        id: item.id,
        art: item.art,
        query: current.query,
        city: current.label,
        label: item.label,
      };
      const next = [entry, ...bookmarks];
      if (!store(BMKEY, next)) {
        notice('Browserul nu a putut salva acest loc.');
        return;
      }
      bookmarks = next;
      notice('Am salvat ' + item.title + '.');
    }
    updateCount();
    document
      .querySelectorAll('[data-action="save"][data-item="' + item.id + '"]')
      .forEach((b) => (b.outerHTML = saveButton(item)));
  }
  function removeSaved(key) {
    const next = bookmarks.filter((b) => b.key !== key);
    if (!store(BMKEY, next)) {
      notice('Nu pot modifica salvările.');
      return;
    }
    bookmarks = next;
    updateCount();
  }
  function updateCount() {
    const el = $('saved').querySelector('b');
    el.hidden = !bookmarks.length;
    el.textContent = bookmarks.length;
  }
  function facts(w) {
    if (w.area.summary) return w.area.summary;
    const e = w.e,
      facts = [];
    if (w.area.previewType) facts.push(w.area.previewType);
    if (w.length) facts.push(meters(w.length) + ' de alei');
    else if (e.beachMeters) facts.push(meters(e.beachMeters) + ' de plajă');
    else if (e.livingStreetMeters) facts.push('Stradă rezidențială');
    else if (e.pierMeters) facts.push('Ponton');
    if (e.foodPlaces) facts.push(e.foodPlaces === 1 ? '1 local' : e.foodPlaces + ' localuri');
    return facts.join(' · ') || (e.waterfront ? 'Pe malul apei' : 'Zonă de plimbare');
  }
  function tags(w) {
    let info = [];
    if (w.area.id && w.e.pedestrianMeters) info.push(['walk', 'Pietonal']);
    if (w.e.playgrounds) info.push(['play', 'Loc de joacă']);
    if (w.e.waterfront) info.push(['water', 'Pe mal']);
    if (w.e.park) info.push(['park', 'Parc']);
    if (w.e.squares.length) info.push(['city', 'Piață']);
    if (w.kids && !w.e.playgrounds) info.push(['baby', 'Cu copii']);
    if (w.area.alert) info.unshift(['flag', 'Atenționare']);
    return info
      .slice(0, 2)
      .map(([id, label]) => `<span class="tag ${id}">${icon(id)}${label}</span>`)
      .join('');
  }
  const durationText = (mins) =>
    [Math.floor(mins / 60) ? Math.floor(mins / 60) + ' h' : '', mins % 60 ? (mins % 60) + ' min' : '']
      .filter(Boolean)
      .join(' ');
  const walkTime = (seconds) => Math.max(1, Math.round(seconds / 60)) + ' min';
  const routeDistance = (n) => meters(Math.round(n / 10) * 10);
  function card(w) {
    if (w.kind === 'route')
      return `<article class="row outing ${w.art}" data-id="${w.id}">
      <button class="result" data-action="choose" data-item="${w.id}">
        <span class="pic">${Art.thumb(w.art)}<span class="number">${icon(w.icon)}</span></span>
        <span class="words"><strong>${esc(w.title)}</strong><span class="meta">${esc(w.summary)}</span>
        <span class="tags"><span class="tag">${icon('timer')}${durationText(w.minutes)} cu pauze</span><span class="tag walk">${icon('walk')}${routeDistance(w.distance)}</span></span></span>
      </button>${saveButton(w)}</article>`;
    const walk = w.kind === 'walk';
    const meta = walk ? facts(w) : foodTypes[w.p.type] || 'Local';
    const sub = walk
      ? tags(w)
      : `<span class="pin-note">${icon('pin')}${w.point ? (w.p.approx ? 'Poziție aproximativă' : esc(w.p.area || current.label)) : 'Caută după nume'}</span>`;
    return `<article class="row" data-id="${w.id}">
      <button class="result" data-action="choose" data-item="${w.id}">
        <span class="pic">${Art.thumb(w.art)}<span class="number ${w.kind}">${walk ? w.rank : icon(foodIcon(w.p.type))}</span></span>
        <span class="words"><strong>${esc(w.title)}</strong><span class="meta">${esc(meta)}</span><span class="tags">${sub}</span></span>
      </button>${saveButton(w)}</article>`;
  }
  function chip(action, key, text, active, ico = '') {
    return `<button class="chip inline" data-action="${action}" data-value="${esc(key)}" aria-pressed="${active}">${ico ? icon(ico) : ''}${text}</button>`;
  }
  function cover(city) {
    if (city.slug === 'iasi-romania') return 'iasi';
    return city.walks.some((w) => w.e.waterfront) || city.country === 'Grecia' ? 'sea' : 'park';
  }
  function stops() {
    if (trip.length < 2) return '';
    return (
      '<div class="stops">' +
      trip.map((l, i) => chip('stop', i, esc(l.label), l === current)).join('') +
      control('minus', 'Elimină oprirea curentă', 'remove') +
      '</div>'
    );
  }
  function cityHead() {
    const l = current,
      long = l.label.length > 5;
    return (
      stops() +
      `<header class="location ${long ? 'long' : ''}">
      ${Art.banner(cover(l))}
      <button data-action="browse" title="Schimbă localitatea">
        <span class="eyebrow">${icon('pin')}${esc(l.country)}</span>
        <h1>${esc(l.label)}${icon('down')}</h1>
      </button></header>`
    );
  }
  function cityGuide() {
    const l = current;
    const options = listFor(tab);
    const valid = criteria().filter(([, , fn]) => options.some(fn) && !options.every(fn));
    const filters = valid.length
      ? `<div class="chips ${tab === 'route' ? 'route-filters' : ''}">${chip('filter', '', 'Toate', !filter)}${valid.map(([id, text]) => chip('filter', id, text, filter === id, id)).join('')}</div>`
      : '';
    const tabs = `<div class="tabs ${l.routes.length ? 'with-routes' : ''}">
      ${l.routes.length ? `<button class="inline" data-action="tab" data-value="route" aria-pressed="${tab === 'route'}">${icon('route')}Ieșiri <b>${l.routes.length}</b></button>` : ''}
      <button class="inline" data-action="tab" data-value="walk" aria-pressed="${tab === 'walk'}">${icon('walk')}Plimbări <b>${l.walks.length}</b></button>
      <button class="inline" data-action="tab" data-value="eat" aria-pressed="${tab === 'eat'}">${icon('coffee')}Localuri <b>${l.food.length}</b></button>
      </div>`;
    const noWalk =
      l.result.status === 'missing'
        ? 'Analiza nu a putut fi încărcată. Poți încerca o căutare live.'
        : 'În datele OpenStreetMap pentru această zonă nu se distinge o promenadă. E posibil să lipsească alei de pe hartă.';
    const content =
      items().map(card).join('') ||
      (tab === 'walk'
        ? empty('Nicio zonă identificată', noWalk)
        : empty(
            'Niciun local în ghid',
            l.gems
              ? 'Nu avem încă suficiente informații despre localuri conduse direct de proprietari.'
              : 'Poți porni o căutare în presă și recenzii. Durează câteva minute.',
            l.gems ? '' : '<button class="primary" data-action="research">Caută localuri</button>'
          ));
    const stamp = l.ts || l.osmDate || l.generatedAt;
    const note =
      tab === 'route'
        ? 'Timpul include pauzele. Distanța e pentru un singur sens. Trasee pietonale calculate cu OSRM pe date OpenStreetMap.'
        : (l.coverageKm
            ? 'Centrul localității, pe o rază de ' + meters(l.coverageKm * 1000) + '. '
            : l.clamped
              ? 'Zona centrală, pe o lățime de circa 10 km. '
              : '') +
          (stamp ? 'Analiză din ' + date(stamp) + '.' : '') +
          (l.guide ? ' Ghid actualizat pe ' + date(l.guide.updated) + '.' : '');
    return (
      cityHead() +
      tabs +
      filters +
      `<div class="results">
      ${tab === 'eat' ? '<p class="note">Localuri alese pentru implicarea proprietarilor. Găsești povestea și sursele în fiecare fișă.</p>' : ''}
      ${tab === 'walk' && l.result.status === 'preview' ? '<p class="note">Rezultate preliminare din OpenFreeMap. Numărăm localurile la 180 m de reper. <button data-action="refresh">Cere analiza completă</button></p>' : ''}
      ${tab === 'walk' && l.result.status === 'weak' ? '<p class="note">Zone mici de plimbare. Verifică accesul înainte de drum.</p>' : ''}
      ${content}</div><footer><p>${note}</p>
      ${tab === 'route' ? '' : `<button data-action="refresh" class="inline">${icon('retry')}Reanalizează</button>`}
      <button data-action="share" class="inline">${icon('share')}Distribuie</button>
      <button data-action="add" class="inline">${icon('plus')}Oprire</button></footer>`
    );
  }
  function external(url, text, cls = '') {
    return `<a class="${cls}" target="_blank" rel="noopener noreferrer" href="${esc(url)}">${esc(text)}${icon('arrow')}</a>`;
  }
  function links(w) {
    const ll = w.point?.map((x) => x.toFixed(6)).join(',');
    const name = encodeURIComponent(w.title + ', ' + current.label);
    const q = ll && !w.p?.approx ? ll : name;
    const apple = !ll || w.p?.approx ? '?q=' + name : '?ll=' + ll + '&q=' + name;
    return `<div class="links">
      ${external('https://www.google.com/maps/search/?api=1&query=' + q, 'Google Maps', 'primary')}
      ${external('https://maps.apple.com/' + apple, 'Apple Maps')}
      ${ll ? external('https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=' + ll, 'Street View') : ''}
      ${external('https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=' + q, 'Indicații pe jos')}</div>`;
  }
  function pairDirections(w, g) {
    const from = w.point.join(','),
      to = g.point.join(',');
    const href =
      'https://www.google.com/maps/dir/?api=1&travelmode=walking&origin=' + from + '&destination=' + to;
    return (
      '<div class="pair">' +
      icon('route') +
      '<div><strong>De la ' +
      esc(w.title) +
      '</strong><br>' +
      meters(distance(w.point, g.point)) +
      ' în linie dreaptă<br>' +
      external(href, 'Vezi traseul pe jos') +
      '</div></div>'
    );
  }
  function sources(list) {
    if (!Array.isArray(list)) return '';
    return list
      .filter((s) => /^https:\/\//.test(s?.url))
      .map((s) => external(s.url, s.title || 'Sursă'))
      .join(' ');
  }
  function detailHead(w) {
    return `<header class="subbar"><button class="inline" data-action="back">${icon('back')}${esc(parentRoute?.title || parentWalk?.title || current.label)}</button>
        ${control('share', 'Distribuie', 'share')}${saveButton(w)}</header>`;
  }
  function routeDetail(r) {
    const points = r.steps.map((step) => step.point.join(','));
    const dir = 'https://www.google.com/maps/dir/?api=1&travelmode=walking&';
    const directions =
      dir +
      new URLSearchParams({
        origin: points[0],
        destination: points.at(-1),
        waypoints: points.slice(1, -1).join('|'),
      });
    const extra = relatedPlace(r.extra);
    return `<div class="detail itinerary ${r.art}">${detailHead(r)}
      <div class="feature"><span class="pic">${Art.thumb(r.art)}</span><div><h2>${esc(r.title)}</h2>
      <p class="meta">${durationText(r.minutes)} cu pauze · ${r.steps.length} opriri</p></div></div>
      <div class="walk-summary">${icon('walk')}${routeDistance(r.distance)} la dus <span>·</span> ${walkTime(r.duration)} de mers</div>
      <div class="links">${external(directions, 'Google Maps', 'primary')}${external(dir + 'destination=' + points[0], 'Până la start')}</div>
      <ol class="timeline">${r.steps
        .map((step, i) => {
          const place = relatedPlace(step.place);
          return `<li>
        ${i ? `<span class="leg">${icon('walk')}${routeDistance(step.meters)} · ${walkTime(step.seconds)}</span>` : ''}
        <button data-action="step" data-value="${i}" aria-pressed="false" title="Arată pe hartă"><b>${i + 1}</b>${esc(step.title)}${icon('pin')}</button>
        <p>${esc(step.text)}</p>
        <div class="pause">${icon('timer')}${durationText(step.pause)} aici ${place ? `<button class="place-link" data-action="choose" data-item="${place.id}">${place.p ? 'Despre local' : 'Despre zonă'} ${icon('right')}</button>` : ''}</div></li>`;
        })
        .join('')}</ol>
      <div class="tip"><strong>De știut înainte de plecare</strong><p>${esc(r.tip)}</p>
        ${extra ? `<button class="place-link" data-action="choose" data-item="${extra.id}">${esc(extra.title)} ${icon('right')}</button>` : ''}
        ${sources(r.sources)}</div>
      <p class="muted">Pauzele sunt sugestii. Timpii de mers sunt estimați pentru un adult și rotunjiți la minut. Google Maps recalculează drumul între opriri. Verifică programul și accesul înainte de plecare.</p>
      <p class="muted">Traseu calculat cu ${external('https://routing.openstreetmap.de/', 'OSRM · FOSSGIS')} pe date ${external('https://www.openstreetmap.org/copyright', '© OpenStreetMap')}.</p>
    </div>`;
  }
  function detail() {
    if (selected.kind === 'route') return routeDetail(selected);
    const w = selected,
      { area, p, e } = w;
    const intro = area ? facts(w) : foodTypes[p.type] || 'Local';
    const story = current.slug && p && Object.hasOwn(stories, p.name) && stories[p.name];
    const notes = area
      ? [
          e.parkPathMeters && meters(e.parkPathMeters) + ' de alei în parc',
          e.pedestrianMeters && meters(e.pedestrianMeters) + ' de străzi pietonale',
          e.footpathMeters > 10 && meters(e.footpathMeters) + ' de poteci',
          e.livingStreetMeters && meters(e.livingStreetMeters) + ' de străzi cu acces auto',
          e.playgrounds && (e.playgrounds === 1 ? 'Un loc de joacă' : e.playgrounds + ' locuri de joacă'),
          e.furniture && 'Bănci sau cișmele pe hartă',
          e.waterfront && 'Acces la mal indicat pe hartă',
        ].filter(Boolean)
      : [];
    return `<div class="detail">
      ${detailHead(w)}
      <div class="feature"><span class="pic">${Art.thumb(w.art)}</span><div><h2>${esc(w.label)}</h2>
      <p class="meta">${esc(intro)}</p></div></div>
      ${p ? `<p>${esc(p.area || '')} · ${!w.point ? 'Fără poziție confirmată' : p.approx ? 'Poziție aproximativă' : 'Localizat pe hartă'}</p>` : tags(w)}
      ${area?.alert ? `<p class="alert">${esc(area.alert)}</p>` : ''}
      ${p && !w.point ? '<button data-action="locateFood" class="inline lookup">' + icon('pin') + 'Caută acest local pe hartă</button>' : ''}
      ${links(w)}
      ${
        !parentRoute
          ? current.routes
              .filter((r) => onRoute(r, w))
              .map(
                (r) =>
                  `<button class="linkrow" data-action="choose" data-item="${r.id}">${icon('route')}<strong>${esc(r.title)}</strong><small>${durationText(r.minutes)}</small>${icon('right')}</button>`
              )
              .join('')
          : ''
      }
      ${parentWalk && w.point && !p.approx ? pairDirections(parentWalk, w) : ''}
      ${
        area
          ? `<h3>Despre zonă</h3>
        ${area.note ? `<p>${esc(area.note)}</p>` : ''}
        ${area.highlightWays
          .filter((way) => way.kind === 'pedestrian' && way.name && !w.label.includes(way.name))
          .slice(0, 2)
          .map((way) => `<p>${icon('walk')} ${esc(way.name)}</p>`)
          .join('')}
        ${notes.length ? `<ul>${notes.map((n) => '<li>' + esc(n) + '</li>').join('')}</ul>` : ''}
        <p class="muted">${area.previewType ? 'Reper preliminar din OpenFreeMap.' : area.note ? '' : 'Lungimile sunt însumate pentru întreaga zonă.'} Verifică accesul și traficul la fața locului.</p>
        ${sources(area.sources)}
        ${
          w.nearby.length
            ? `<h3>O pauză în apropiere</h3><p class="muted">Distanțe în linie dreaptă de la centrul zonei</p>
        ${w.nearby
          .slice(0, 4)
          .map(
            ({ g, d }) =>
              `<button class="linkrow" data-action="choose" data-item="${g.id}">${icon(foodIcon(g.p.type))}<strong>${esc(g.title)}</strong><small>${meters(d)}</small>${icon('right')}</button>`
          )
          .join('')}`
            : ''
        }
        <div class="advice">${current.suggestions ? advisory() : `<button class="inline" data-action="suggest">${icon('star')}Cere o a doua opinie de la AI</button>`}</div>`
          : `<h3>Despre proprietari</h3>
          <p>${esc(story || p.evidence || '')}</p>
          ${p.confidence !== 'high' ? '<p class="muted">Implicarea de zi cu zi a proprietarilor este mai puțin documentată.</p>' : ''}
          ${story ? '<details><summary>Notele cercetării</summary><p lang="en">' + esc(p.evidence) + '</p></details>' : ''}
          <p class="muted">${esc(p.source || '')}</p>${sources(p.sources)}`
      }
      <details class="feedback"><summary>Ai fost aici? Cum ți s-a părut?</summary>
        <form id="feedback"><textarea name="comment" maxlength="500" placeholder="Ce ai observat? (opțional)" aria-label="Observații"></textarea>
          <button name="up" class="inline">${icon('up')}Se potrivește</button><button name="down" class="inline">${icon('bad')}Nu prea</button></form></details>
    </div>`;
  }
  function advisory() {
    const tokens = normTokens(selected.label + ' ' + selected.area.names.join(' '));
    const hit = current.suggestions.find((s) => normTokens(s.name).some((t) => tokens.includes(t)));
    return hit
      ? 'Opinie AI · ' + esc(hit.why || hit.name)
      : 'AI nu a identificat această zonă în sugestiile sale.';
  }
  function directoryRows() {
    return entries().filter((r) => !region || (region === 'recent' ? r.visited : r.country === region));
  }
  function directory() {
    const saved = mode === 'saved';
    const rows = saved ? bookmarks : directoryRows();
    const label = saved ? 'Salvate' : 'Explorează';
    const header = `<header class="subbar">${current || saved ? control('back', 'Înapoi', 'back') : ''}<h2>${label}</h2><b>${rows.length}</b></header>`;
    if (saved)
      return (
        header +
        (rows
          .map(
            (r, i) => `<div class="savedrow"><button class="linkrow" data-action="reopen" data-value="${i}">
      <span class="pic">${Art.thumb(r.art)}</span><strong>${esc(r.title)}<small>${esc(r.city)}</small></strong></button>
      ${control('close', 'Elimină ' + r.title, 'unsave', 'data-value="' + i + '"')}</div>`
          )
          .join('') ||
          empty(
            'Păstrează o idee de plimbare',
            'Apasă semnul de carte de lângă o ieșire, o plimbare sau un local. Le vei găsi aici, pe acest dispozitiv.',
            '<button class="primary" data-action="browse">Explorează locuri</button>'
          ))
      );
    return (
      header +
      `<div class="chips">${['', 'România', 'Grecia', 'recent'].map((k) => chip('region', k, k === 'recent' ? 'Istoric' : k || 'Toate', k === region)).join('')}</div>
      <div class="directory">${
        rows
          .map(
            (r, i) =>
              `<button class="linkrow" data-action="open" data-value="${i}">${icon(r.visited ? 'timer' : 'pin')}<strong>${esc(r.label)}</strong><small>${r.count ? r.count + (r.count === 1 ? ' local' : ' localuri') : esc(r.country)}</small>${icon('right')}</button>`
          )
          .join('') ||
        empty('Încă nu ai căutări live', 'Aici apar localitățile analizate live pe acest dispozitiv.')
      }</div>`
    );
  }
  function browse(next) {
    stop();
    closeSearch();
    mode = next;
    region = '';
    sheet('half');
    render();
  }
  function render() {
    $panel.innerHTML = mode !== 'guide' ? directory() : selected ? detail() : cityGuide();
    $panel.scrollTop = 0;
    $('explore').classList.toggle('on', mode === 'explore');
    $('saved').classList.toggle('on', mode === 'saved');
    document.title =
      (mode === 'guide'
        ? (selected ? selected.title + ' · ' : '') + current.label
        : mode === 'saved'
          ? 'Salvate'
          : 'Explorează') + ' · Promenade Finder';
    redraw();
  }

  // Map. Paint only the visible subset. Never infer a precise pin from a city name.
  function marker(point, html, cls, action, title, priority = 0) {
    const pin = L.marker(point, {
      icon: L.divIcon({ html, className: 'guide-pin ' + cls, iconSize: [32, 32], iconAnchor: [16, 16] }),
      title,
      alt: title,
      keyboard: true,
      zIndexOffset: priority,
      bubblingMouseEvents: false,
      riseOnHover: true,
    });
    pin.on('click', action).addTo(marks);
    pin.getElement()?.setAttribute('aria-label', title);
    return pin;
  }
  function focusStep(i, fromMap = false) {
    const buttons = $panel.querySelectorAll('[data-action="step"]');
    const button = buttons[i];
    if (!button) return;
    if (document.body.dataset.sheet === 'list' || (fromMap && document.body.dataset.sheet === 'map'))
      sheet('half');
    buttons.forEach((el) => el.setAttribute('aria-pressed', el === button));
    for (const [pin, { w }] of pins) pin.getElement().classList.toggle('active', w.rank === i + 1);
    map.invalidateSize({ pan: false });
    map.setView(selected.steps[i].point, Math.max(map.getZoom(), 17));
    if (fromMap || isMobile()) button.scrollIntoView({ block: 'center' });
  }
  function drawRoute(r) {
    const active = r === selected;
    const open = () => choose(r);
    const style = { interactive: !active, bubblingMouseEvents: false, opacity: 1, lineCap: 'round' };
    L.polyline(r.path, { ...style, color: '#fffdf8', weight: active ? 10 : 7 })
      .addTo(marks)
      .on('click', open);
    const line = L.polyline(r.path, { ...style, className: 'route-line ' + r.art, weight: active ? 6 : 4 })
      .addTo(marks)
      .on('click', open);
    const stops = active ? r.steps.map((step, i) => ({ ...step, kind: 'step', rank: i + 1 })) : [r];
    for (const w of stops) {
      const label = ((w.kind === 'route' || isMobile()) && w.short) || w.title;
      const title = active ? w.rank + '. ' + w.title : w.title;
      const pin = marker(
        w.point,
        `<i>${active ? w.rank : icon(r.icon)}</i><span class="pin-label">${esc(label)}</span>`,
        'route ' + r.art + (active ? ' step' : ''),
        active ? () => focusStep(w.rank - 1, true) : open,
        title
      );
      pins.set(pin, { w, l: current, line });
      if (!active) {
        pin.on('mouseover', () => hover(w, current, true));
        pin.on('mouseout', () => hover(w, current, false));
      }
    }
  }
  function drawItem(w, l) {
    const walk = w.kind === 'walk';
    if (!w.point || !layers[w.kind]) return;
    if (l === current && filter && w.kind === tab && !items().includes(w)) return;
    const active = w === selected && l === current;
    const open = () => (l === current ? choose(w) : activate(l, w.kind, w.id));
    if (w.area) {
      const shape = {
        color: active ? '#e46535' : '#20875d',
        weight: active ? 3 : 2,
        fillOpacity: 0.16,
        opacity: 0.9,
        bubblingMouseEvents: false,
      };
      const paint = (layer) => layer.on('click', open).addTo(marks);
      if (w.area.hull.length > 2) paint(L.polygon(w.area.hull, { ...shape, dashArray: '4 4', weight: 1.6 }));
      for (const way of w.area.highlightWays) {
        if (!way.coords.length) continue;
        if (['park', 'beach', 'square', 'leisuredest'].includes(way.kind) && way.coords.length > 3)
          paint(L.polygon(way.coords, shape));
        else paint(L.polyline(way.coords, { ...shape, weight: 4 }));
      }
    }
    const label = `<span class="pin-label">${esc(w.title)}</span>`;
    const cls = w.kind + (active ? ' active' : '') + (w.p?.approx ? ' approx' : '');
    const pin = marker(
      w.point,
      `<i>${walk ? w.rank : icon(foodIcon(w.p.type))}</i>${label}`,
      cls,
      open,
      w.title + (w.p?.approx ? ' (aproximativ)' : ''),
      active ? 3000 : walk ? 1000 : 0
    );
    pins.set(pin, { w, l });
    pin.on('mouseover', () => hover(w, l, true));
    pin.on('mouseout', () => hover(w, l, false));
  }
  function hover(w, l, on) {
    if (l !== current) return;
    $panel.querySelector('[data-id="' + w.id + '"]')?.classList.toggle('hover', on);
    pins.forEach((value, pin) => {
      if (value.w === w) {
        pin.getElement().classList.toggle('hover', on);
        value.line?.setStyle({ weight: on ? 7 : 4 });
      }
    });
  }
  function layoutLabels() {
    const used = [];
    const xy = (pin) => map.latLngToContainerPoint(pin.getLatLng());
    const overlaps = (x, y, w, h) => used.some((b) => x < b[2] && x + w > b[0] && y < b[3] && y + h > b[1]);
    const size = map.getSize();
    const ordered = Array.from(pins).sort(
      (a, b) =>
        Number(b[1].w === selected) - Number(a[1].w === selected) ||
        Number(a[1].w.kind === 'eat') - Number(b[1].w.kind === 'eat')
    );
    for (const [pin, { w }] of ordered) {
      const el = pin.getElement();
      const { x, y } = xy(pin);
      const r =
        w.kind === 'step' && size.x < 375
          ? 14
          : w.kind === 'route' || w.kind === 'step'
            ? 18
            : w.area
              ? size.x < 380
                ? 13
                : 17
              : 14;
      const hidden =
        w !== selected && w.kind !== 'step' && overlaps(x - r + 4, y - r + 4, (r - 4) * 2, (r - 4) * 2);
      el.style.visibility = hidden ? 'hidden' : '';
      if (!hidden) used.push([x - r, y - r, x + r, y + r]);
    }
    const base = $('map').getBoundingClientRect();
    for (const id of ['tools', 'toggle-map', 'layers']) {
      const box = $(id).getBoundingClientRect();
      if (box.width)
        used.push([
          box.left - base.left - 2,
          box.top - base.top - 2,
          box.right - base.left + 2,
          box.bottom - base.top + 2,
        ]);
    }
    for (const [pin, { w }] of ordered) {
      const el = pin.getElement(),
        label = el.querySelector('.pin-label');
      el.classList.remove('labeled', 'left', 'top', 'below');
      if (el.style.visibility === 'hidden' || (w.kind === 'eat' && w !== selected)) continue;
      const { x, y } = xy(pin),
        width = label.offsetWidth;
      const side = w.rank % 2 === 0 ? -1 : 1;
      for (const dir of [side, -side, 0, 2]) {
        const left = dir === 1 ? x + 21 : dir === -1 ? x - 21 - width : x - width / 2;
        const top = dir === 2 ? y + 24 : dir ? y - 15 : y - 56;
        if (
          left < 3 ||
          left + width > size.x - 4 ||
          top < 2 ||
          top + 31 > size.y - 7 ||
          overlaps(left, top, width, 31)
        )
          continue;
        used.push([left, top, left + width, top + 31]);
        el.classList.add('labeled');
        if (dir === -1) el.classList.add('left');
        if (!dir) el.classList.add('top');
        if (dir === 2) el.classList.add('below');
        break;
      }
    }
  }
  function fit(every = false) {
    map.invalidateSize({ pan: false });
    if (mode === 'guide' && tab === 'route') {
      const positions = selected ? selected.path : items().flatMap((r) => r.path);
      const small = isMobile(),
        h = map.getSize().y;
      const pad = small
        ? Math.min(h * (selected ? 0.135 : 0.22), selected ? 48 : 62)
        : Math.min(h * 0.15, 84);
      const step = $panel.querySelector('[data-action="step"][aria-pressed="true"]');
      if (step && !every) {
        map.setView(selected.steps[+step.dataset.value].point, Math.max(map.getZoom(), 17));
        layoutLabels();
        return;
      }
      if (step) {
        step.setAttribute('aria-pressed', 'false');
        for (const [pin] of pins) pin.getElement().classList.remove('active');
      }
      map.fitBounds(positions, {
        paddingTopLeft: [small ? 45 : 100, pad],
        paddingBottomRight: [small ? 72 : 100, pad + (small ? 8 : 0)],
        maxZoom: selected ? 17.5 : 15,
      });
    } else if (mode === 'guide' && selected && !every) {
      if (selected.point) {
        if (parentWalk && !selected.p.approx)
          map.fitBounds([parentWalk.point, selected.point], { padding: [65, 70], maxZoom: 17 });
        else if (selected.area?.shape?.length)
          map.fitBounds(selected.area.shape, { padding: [50, 55], maxZoom: 17 });
        else if (selected.area?.hull.length > 2)
          map.fitBounds(selected.area.hull, { padding: [50, 55], maxZoom: 17 });
        else map.setView(selected.point, 16);
      } else map.setView(current.center, 14);
    } else {
      const positions = [];
      if (mode === 'guide') {
        for (const [pin, { w, l }] of pins) {
          if (!every && l !== current) continue;
          if (!every && tab !== w.kind && (tab === 'walk' ? l.walks : l.food).some((item) => item.point))
            continue;
          positions.push(pin.getLatLng());
        }
        if (!positions.length)
          for (const [pin, { l }] of pins) if (l === current) positions.push(pin.getLatLng());
        if (!positions.length) positions.push(current.center);
      } else if (mode === 'explore') {
        for (const row of directoryRows()) positions.push([row.lat, row.lon]);
      } else marks.eachLayer((p) => positions.push(p.getLatLng()));
      if (!positions.length) map.setView(current?.center || [45.8, 25], current ? 13 : 6);
      else {
        const small = isMobile(),
          h = map.getSize().y;
        const pad = small ? Math.min(h * 0.18, 47) : 66;
        map.fitBounds(positions, {
          paddingTopLeft: [small ? 50 : Math.min(100, map.getSize().x / 6), pad],
          paddingBottomRight: [small ? 65 : Math.min(100, map.getSize().x / 6), pad + (small ? 16 : 30)],
          maxZoom: mode === 'guide' ? 15 : 12,
        });
      }
    }
    layoutLabels();
  }
  // At country scale dozens of coastal villages share the same few pixels.
  // Show their count until a tap or a manual zoom separates them.
  function towns() {
    if (mode !== 'explore') return;
    marks.clearLayers();
    const groups = [];
    for (const row of directoryRows()) {
      const point = [row.lat, row.lon],
        pixel = map.latLngToContainerPoint(point);
      const near = groups.find((g) => pixel.distanceTo(g.pixel) < 36);
      if (near) near.rows.push(row);
      else groups.push({ pixel, rows: [row] });
    }
    for (const { rows } of groups) {
      const bounds = L.latLngBounds(rows.map((r) => [r.lat, r.lon]));
      const shared = rows.length > 1;
      const title = shared ? rows.length + ' localități' : rows[0].label;
      const open = () =>
        shared ? map.fitBounds(bounds, { padding: [70, 70], maxZoom: 17 }) : search([rows[0].query]);
      const pin = marker(
        bounds.getCenter(),
        shared ? '<i>' + rows.length + '</i>' : '<i></i>',
        shared ? 'cluster' : 'town',
        open,
        title
      );
      pin.bindTooltip(esc(title), { direction: 'top', offset: [0, -10] });
    }
  }
  function redraw() {
    if (map.getZoom() == null) map.setView(current?.center || [45.8, 25], current ? 13 : 6);
    map.closePopup();
    marks.clearLayers();
    pins.clear();
    $('layers').hidden = mode !== 'guide' || tab === 'route';
    for (const k of ['walk', 'eat']) {
      $('layer-' + k).setAttribute('aria-pressed', layers[k]);
      $('layer-' + k).disabled = !trip.some((l) => all(l).some((w) => w.kind === k && w.point));
    }
    if (mode === 'guide') {
      if (tab === 'route') {
        for (const route of selected ? [selected] : items()) drawRoute(route);
      } else {
        for (const loc of trip) for (const w of [...loc.walks, ...loc.food]) drawItem(w, loc);
      }
    } else if (mode === 'saved') {
      bookmarks.forEach((r, i) => {
        if (r.point)
          marker(r.point, '<i>' + icon('bookmark') + '</i>', r.kind, () => reopen(i), r.title).bindTooltip(
            esc(r.title)
          );
      });
    }
    fit();
    towns();
  }
  map.on('moveend', layoutLabels);
  map.on('zoomend', towns);
  $('zoom-in').onclick = () => map.zoomIn();
  $('zoom-out').onclick = () => map.zoomOut();
  $('fit').onclick = () => fit(true);
  for (const key of ['walk', 'eat']) {
    $('layer-' + key).onclick = () => {
      layers[key] = !layers[key];
      if (!layers.walk && !layers.eat) {
        const other = key === 'walk' ? 'eat' : 'walk';
        if ($('layer-' + other).disabled) {
          layers[key] = true;
          notice('Acesta este singurul strat disponibil.');
          return;
        }
        layers[other] = true;
      }
      if (!layers[key] && selected?.kind === key) {
        selected = null;
        parentWalk = parentRoute = null;
      }
      if (!layers[tab]) {
        tab = key === 'walk' ? 'eat' : 'walk';
        filter = '';
        render();
        updateUrl();
      } else redraw();
    };
  }
  async function reverse(lat, lon) {
    const resp = await nominatim(
      'https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=13&lat=' + lat + '&lon=' + lon
    );
    const a = (await resp.json()).address || {};
    const name = a.city || a.town || a.village || a.municipality || a.hamlet || a.suburb;
    if (!name) throw Error('Nu am găsit localitatea.');
    return (
      entries().find((r) => fold(r.label) === fold(name) && distance([lat, lon], [r.lat, r.lon]) < 10000)
        ?.query || [name, a.county, a.country].filter(Boolean).join(', ')
    );
  }
  map.on(isTouch ? 'contextmenu' : 'click', async (e) => {
    if (e.originalEvent?.target.closest('.guide-pin')) return;
    const popup = L.popup().setLatLng(e.latlng).setContent('Caut localitatea…').openOn(map);
    try {
      const q = await reverse(e.latlng.lat, e.latlng.lng);
      const button = document.createElement('button');
      button.className = 'primary';
      button.textContent = 'Adaugă ' + q.split(',')[0];
      button.onclick = () => {
        map.closePopup();
        search([q], { add: true });
      };
      popup.setContent(button);
    } catch {
      popup.setContent('Nu pot identifica localitatea.');
    }
  });
  function sheet(size) {
    document.body.dataset.sheet = size;
    const big = size === 'map';
    $('toggle-map').innerHTML = icon(big ? 'list' : 'map') + (big ? 'Listă' : 'Hartă');
    $('grip').setAttribute('aria-expanded', size === 'list');
  }
  $('toggle-map').onclick = () => {
    sheet(document.body.dataset.sheet === 'map' ? 'half' : 'map');
    fit();
  };
  let gripStart;
  $('grip').onpointerdown = (e) => {
    gripStart = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  $('grip').onpointerup = (e) => {
    const delta = e.clientY - gripStart;
    sheet(
      Math.abs(delta) > 20
        ? delta < 0
          ? 'list'
          : 'half'
        : document.body.dataset.sheet === 'list'
          ? 'half'
          : 'list'
    );
    fit();
  };
  $('grip').onclick = (e) => {
    if (!e.detail) {
      sheet(document.body.dataset.sheet === 'list' ? 'half' : 'list');
      fit();
    }
  };
  let resized;
  new ResizeObserver(() => {
    clearTimeout(resized);
    resized = setTimeout(() => {
      if (map.getZoom() != null) fit();
    }, 60);
  }).observe($('map'));

  // Search and navigation
  const q = $('q'),
    choices = $('suggestions');
  let adding = false;
  function closeSearch() {
    choices.hidden = true;
    q.setAttribute('aria-expanded', 'false');
    q.removeAttribute('aria-activedescendant');
    highlight = -1;
  }
  function autocomplete() {
    const term = fold(q.value.split(';').pop());
    const rows = entries();
    const recommended = ['Iași', 'Piatra Neamț', 'Sibiu', 'Constanța', 'Nea Potidea'];
    suggestions = term
      ? rows.filter((r) => [r.label, r.query, r.slug].some((s) => s && fold(s).includes(term))).slice(0, 6)
      : recommended.map((label) => rows.find((r) => r.label === label)).filter(Boolean);
    highlight = -1;
    q.removeAttribute('aria-activedescendant');
    choices.innerHTML =
      `<div class="eyebrow">${adding ? 'Adaugă o oprire' : term ? 'În ghid' : 'De descoperit'}</div>` +
      suggestions
        .map(
          (r, i) =>
            `<button role="option" aria-selected="false" id="opt${i}" data-index="${i}" class="linkrow">${icon('pin')}<strong>${esc(r.label)}</strong><small>${esc(r.country)}</small></button>`
        )
        .join('') +
      (term
        ? `<button class="linkrow" role="option" data-index="-1">${icon('search')}<strong>Caută „${esc(q.value)}”</strong>${icon('right')}</button>`
        : '') +
      '<p>Mai multe opriri? Scrie Iași; Roman; Sibiu</p>';
    choices.hidden = false;
    q.setAttribute('aria-expanded', 'true');
  }
  function submit(i) {
    const queries = q.value.split(';');
    if (suggestions[i]) queries[queries.length - 1] = suggestions[i].query;
    if (!queries.join('').trim()) {
      q.focus();
      return;
    }
    search(queries, { add: adding });
    adding = false;
  }
  q.onfocus = q.oninput = autocomplete;
  q.onkeydown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      q.blur();
      closeSearch();
      adding = false;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (choices.hidden) autocomplete();
      if (!suggestions.length) return;
      highlight = (highlight + (e.key === 'ArrowDown' ? 1 : -1) + suggestions.length) % suggestions.length;
      choices
        .querySelectorAll('button')
        .forEach((el, i) => el.setAttribute('aria-selected', i === highlight));
      q.setAttribute('aria-activedescendant', 'opt' + highlight);
      $('opt' + highlight).scrollIntoView({ block: 'nearest' });
    }
  };
  $('search').onsubmit = (e) => {
    e.preventDefault();
    submit(highlight);
  };
  // Safari blurs the input before click and supplies no relatedTarget for buttons.
  choices.onmousedown = (e) => e.preventDefault();
  choices.onclick = (e) => {
    const el = e.target.closest('button');
    if (el) submit(Number(el.dataset.index));
  };
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('#searchbox')) {
      closeSearch();
      adding = false;
    }
  });
  $('searchbox').onfocusout = (e) => {
    if (e.relatedTarget && !$('searchbox').contains(e.relatedTarget)) closeSearch();
  };
  $('near').onclick = () => {
    stop();
    closeSearch();
    q.blur();
    if (!navigator.geolocation) {
      notice('Acest browser nu oferă acces la locație.');
      return;
    }
    const { signal } = (job = new AbortController());
    notice('Caut localitatea ta…', true);
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        if (signal.aborted) return;
        try {
          const name = await reverse(coords.latitude, coords.longitude);
          if (!signal.aborted) search([name]);
        } catch {
          if (!signal.aborted) notice('Nu pot identifica localitatea. Încearcă o căutare după nume.');
        }
      },
      (e) => {
        if (!signal.aborted)
          notice(
            e.code === 1
              ? 'Accesul la locație este oprit. Poți căuta după nume.'
              : 'Nu am putut afla locația ta.'
          );
      },
      { timeout: 14000, maximumAge: 300000 }
    );
  };
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || $('about').open || e.target.matches('input,textarea')) return;
    if (e.key === 'Escape') {
      if (job) stop();
      else if (!choices.hidden) closeSearch();
      else back();
    }
    if (e.key === '/' && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      q.focus();
    }
  });
  async function share() {
    updateUrl();
    try {
      if (navigator.share && isTouch) await navigator.share({ title: document.title, url: location.href });
      else {
        await navigator.clipboard.writeText(location.href);
        notice('Am copiat linkul.');
      }
    } catch (e) {
      if (e.name !== 'AbortError') window.prompt('Copiază linkul', location.href);
    }
  }
  async function reopen(i) {
    const b = bookmarks[i];
    await search([b.query], { view: b.kind });
    if (current?.query !== b.query) return;
    const match = all().find(
      (w) =>
        w.label === b.label &&
        w.kind === b.kind &&
        (!b.point || (w.point && distance(b.point, w.point) < 200))
    );
    if (match) choose(match);
    else notice('Locul nu mai apare în analiza curentă.');
  }
  const actions = {
    step: (b) => focusStep(+b.dataset.value),
    choose: (b) => choose(all().find((w) => w.id === b.dataset.item)),
    save: (b) => toggleSaved(all().find((w) => w.id === b.dataset.item)),
    unsave: (b) => {
      removeSaved(bookmarks[+b.dataset.value].key);
      render();
    },
    reopen: (b) => reopen(+b.dataset.value),
    open: (b) => search([directoryRows()[+b.dataset.value].query]),
    filter: (b) => {
      filter = b.dataset.value;
      render();
    },
    region: (b) => {
      region = b.dataset.value;
      render();
    },
    stop: (b) => activate(trip[+b.dataset.value]),
    remove: () => {
      trip = trip.filter((l) => l !== current);
      activate(trip[0]);
    },
    tab: (b) => {
      filter = '';
      tab = b.dataset.value;
      if (tab !== 'route') layers[tab] = true;
      render();
      updateUrl();
    },
    back,
    share,
    refresh: () => search([current.query], { refresh: true, view: tab }),
    browse: () => browse('explore'),
    add: () => {
      adding = true;
      q.focus();
    },
    async locateFood(button) {
      // Missing coordinates should never trigger bulk geocoding in the background.
      const loc = current,
        item = selected;
      button.disabled = true;
      button.textContent = 'Caut pe hartă…';
      try {
        const name = item.title.split(' (')[0] + ', ' + loc.label;
        const response = await nominatim(
          'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=' + encodeURIComponent(name)
        );
        const hits = await response.json();
        const hit = hits.find(
          (r) =>
            ['amenity', 'shop', 'tourism'].includes(r.category) &&
            distance(loc.center, [+r.lat, +r.lon]) < 10000
        );
        if (!hit) {
          button.textContent = 'Nu am găsit o poziție sigură.';
          return;
        }
        item.point = [+hit.lat, +hit.lon];
        if (loc === current && item === selected) render();
      } catch {
        button.disabled = false;
        button.textContent = 'Reîncearcă localizarea';
      }
    },
    async suggest(b) {
      const loc = current,
        item = selected;
      b.disabled = true;
      b.textContent = 'Verific sugestiile…';
      const hits = await fetchSuggestions(loc.query);
      if (hits) loc.suggestions = hits;
      if (item !== selected || !b.isConnected) return;
      if (hits) b.parentNode.textContent = advisory();
      else {
        b.disabled = false;
        b.textContent = 'Serviciu indisponibil. Reîncearcă';
      }
    },
    async research(b) {
      const loc = current;
      b.disabled = true;
      b.textContent = 'Caut în presă și recenzii…';
      try {
        loc.gems = await fetchLiveGems(
          loc.query,
          (mins) => (b.textContent = 'Caut localuri · ' + mins + ' min')
        );
        prepareFood(loc);
        if (loc === current) render();
      } catch {
        b.disabled = false;
        b.textContent = 'Serviciu indisponibil. Reîncearcă';
      }
    },
  };
  $panel.onclick = (e) => {
    const button = e.target.closest('[data-action]');
    if (button) actions[button.dataset.action](button);
  };
  for (const event of ['mouseover', 'mouseout', 'focusin', 'focusout']) {
    $panel.addEventListener(event, (e) => {
      const id = e.target.closest('[data-id]')?.dataset.id;
      if (id)
        hover(
          all().find((w) => w.id === id),
          current,
          event === 'mouseover' || event === 'focusin'
        );
    });
  }
  $panel.onsubmit = async (e) => {
    e.preventDefault();
    const form = e.target,
      w = selected;
    const entry = {
      kind: w.area ? 'area' : 'gem',
      locality: current.label,
      label: w.area?.label || w.title,
      rank: w.rank,
      score: w.area?.score,
      confidence: w.p?.confidence,
      evidence: w.area ? facts(w) : w.p.evidence,
      verdict: e.submitter.name,
      comment: form.elements.comment.value.trim(),
      ts: new Date().toISOString(),
      ua: isTouch ? 'touch' : 'desktop',
    };
    form.textContent = 'Trimit…';
    try {
      await postFeedback(entry);
      form.textContent = 'Mulțumesc pentru observații!';
    } catch {
      queueFeedback(entry);
      form.textContent = 'Amânat până la reconectare.';
    }
  };
  $('cancel').onclick = stop;
  $('explore').onclick = () => (mode === 'explore' && current ? back() : browse('explore'));
  $('saved').onclick = () => (mode === 'saved' ? back() : browse('saved'));
  $('info').onclick = () => $('about').showModal();
  $('about').onclick = (e) => {
    if (e.target === $('about')) $('about').close();
  };
  async function boot() {
    updateCount();
    flushFeedbackQueue();
    sheet('half');
    const params = new URLSearchParams(location.search);
    const queries = (params.get('p') || params.get('q') || 'Iași').split(/[|;]/);
    notice('Deschid ghidul…', true);
    try {
      const signal = new AbortController().signal;
      const [index, notes] = await Promise.all([
        dataset('gems/index', signal),
        dataset('gems/stories-ro', signal).catch(() => ({})),
      ]);
      catalogue = index.localities;
      stories = notes;
    } catch {
      notice('Catalogul nu este disponibil.');
    }
    if (job || current || mode !== 'guide') return;
    search(queries, {
      city: params.get('city'),
      view: params.get('view'),
      item: params.get('item'),
      from: params.get('from'),
    });
  }
  boot();
})();
