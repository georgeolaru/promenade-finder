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
