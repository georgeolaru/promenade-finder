import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import Promenade from '../promenade.js';

const json = (path) => JSON.parse(readFileSync(new URL('../' + path + '.json', import.meta.url)));
const rows = json('gems/index').localities;
const slugs = new Set(rows.map((r) => r.slug));
assert.equal(slugs.size, rows.length);
const single = (overrides = {}) => ({
  label: 'Walkable area',
  evidence: {
    livingStreetMeters: 500,
    foodPlaces: 1,
    squares: [],
    ...overrides,
  },
});
assert.equal(
  Promenade.includeArea(single()),
  false,
  'A residential street with a single café is not a promenade'
);
assert.equal(Promenade.includeArea(single({ park: true })), true);
assert.equal(
  Promenade.includeArea(single({ livingStreetMeters: 0, pierMeters: 140, waterfront: true })),
  false
);
assert.equal(
  Promenade.includeArea(
    single({ livingStreetMeters: 0, pierMeters: 140, waterfront: true, beachMeters: 180 })
  ),
  true
);
assert.equal(
  Promenade.includeArea({ ...single({ foodPlaces: 4 }), label: 'Strada Vidin' }, [45.27, 28.46]),
  false
);
assert.equal(Promenade.includeArea({ ...single({ foodPlaces: 4 }), label: 'Strada Vidin' }, [48, 26]), true);
for (const row of rows) {
  const walk = json('walk/' + row.slug),
    { places } = json('gems/' + row.slug);
  assert.equal(places.length, row.count, row.slug);
  assert.ok(Math.hypot((walk.place.lat - row.lat) * 111, (walk.place.lon - row.lon) * 76) < 10, row.slug);
  for (const p of places.filter((p) => p.lat)) {
    assert.ok(
      Math.hypot((p.lat - row.lat) * 111, (p.lon - row.lon) * 76) < 10,
      p.name + ' far from ' + row.label
    );
  }
  if (row.slug === 'piatra-neamt-romania')
    assert.deepEqual(
      walk.result.areas.map((a) => a.label),
      ['Parc Central', 'Ștrandul Tineretului Piatra-Neamț', 'Traseu 3 Căldări']
    );
}
console.log('Verified ' + rows.length + ' destinations, pins and walking exclusions');

const iasi = rows.find((row) => row.slug === 'iasi-romania');
const { areas, routes } = json('walk/' + iasi.guide);
const original = json('walk/' + iasi.slug).result.areas;
const food = json('gems/' + iasi.slug);
const refs = new Set([
  ...original.map((a) => a.label.split(' · ')[0]),
  ...areas.map((a) => a.id),
  ...food.places.map((p) => p.name),
]);
assert.equal(areas.length + original.length, 14);
assert.equal(iasi.count, 24);
assert.equal(food.places[0].name, 'Jassyro Specialty Coffee');
assert.deepEqual(
  food.places.slice(21).map((p) => p.name),
  ['Cosi Buono', 'Pepperoni Dog', 'Leche']
);
for (const alias of ['iasi', 'iasi-rom-nia', 'ia-i-rom-nia']) assert.deepEqual(json('gems/' + alias), food);
const dist = (a, b) => Math.hypot((a[0] - b[0]) * 111190, (a[1] - b[1]) * 75600);
const local = (p) => assert.ok(dist(p, [iasi.lat, iasi.lon]) < 6000);
const sources = (item) =>
  assert.ok(item.sources.length && item.sources.every((s) => new URL(s.url).protocol === 'https:'));
const ids = new Set();
for (const item of [...areas, ...routes]) {
  assert.match(item.id, /^[a-z-]+$/);
  assert.ok(!ids.has(item.id));
  ids.add(item.id);
  sources(item);
}
for (const p of food.places.slice(21)) sources(p);
for (const area of areas) {
  local(area.center);
  area.shape?.forEach(local);
  if (area.shape && (area.evidence.park || area.evidence.squares))
    assert.deepEqual(area.shape[0], area.shape.at(-1), area.label);
}
assert.deepEqual(
  routes.map((r) => r.id),
  ['inghetata', 'copou', 'la-pas', 'ciric']
);
for (const r of routes) {
  assert.ok(r.minutes * 60 > r.duration);
  assert.ok(r.steps.length >= 3 && r.steps.length <= 5);
  if (r.extra) assert.ok(refs.has(r.extra));
  let index = 0,
    walked = 0,
    seconds = 0;
  r.path.forEach(local);
  for (const [i, step] of r.steps.entries()) {
    if (step.place) assert.ok(refs.has(step.place), step.place);
    const next = r.path.findIndex((point, n) => n >= index && dist(point, step.point) < 1);
    assert.ok(next >= 0, step.title);
    if (!i) {
      assert.equal(next, 0);
      continue;
    }
    const length = r.path
      .slice(index + 1, next + 1)
      .reduce((sum, p, j) => sum + dist(p, r.path[index + j]), 0);
    assert.ok(Math.abs(length - step.meters) < 3, step.title + ' path distance');
    assert.ok(step.seconds > 0);
    walked += step.meters;
    seconds += step.seconds;
    index = next;
  }
  assert.equal(index, r.path.length - 1);
  const total = r.duration / 60 + r.steps.reduce((sum, step) => sum + step.pause, 0);
  assert.equal(Math.round(total / 5) * 5, r.minutes);
  assert.ok(Math.abs(walked - r.distance) < 1 && Math.abs(seconds - r.duration) < 1);
}
const street = {
  type: 'way',
  id: 10,
  tags: { name: 'Strada Mare', highway: 'pedestrian' },
  geometry: [
    { lat: 47.166, lon: 27.58 },
    { lat: 47.169, lon: 27.58 },
  ],
};
const square = {
  type: 'relation',
  id: 10,
  tags: { type: 'multipolygon', place: 'square', name: 'Piața Unirii' },
  center: { lat: 47.166, lon: 27.58 },
};
const result = Promenade.analyze([street, square]);
assert.deepEqual(result.areas[0].evidence.squares, ['Piața Unirii']);
assert.ok(result.areas[0].names.includes('Strada Mare'));
assert.ok(
  result.areas[0].highlightWays.every((w) => w.coords.length > 1),
  'never invent the shape of a relation'
);
console.log('Verified Iași walking geometry, ordered stops, place links and sources');
