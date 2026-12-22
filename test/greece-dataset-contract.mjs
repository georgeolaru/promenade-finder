import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const index = JSON.parse(readFileSync(path.join(root, 'gems/index.json'), 'utf8'));
const app = readFileSync(path.join(root, 'app.js'), 'utf8');
const greek = index.localities.filter((entry) => entry.slug.endsWith('-greece'));
const panorama = greek.find((entry) => entry.slug === 'panorama-thessaloniki-greece');
const neaPotideaWalk = JSON.parse(
  readFileSync(path.join(root, 'walk/nea-potidea-greece.json'), 'utf8')
);

function distanceKm(aLat, aLon, bLat, bLon) {
  const toRad = (degrees) => degrees * Math.PI / 180;
  const dLat = toRad(bLat - aLat);
  const dLon = toRad(bLon - aLon);
  const x = Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

assert.ok(greek.length > 0, 'the Greece screening should be present');
assert.equal(panorama.screeningRadiusKm, 2, 'Panorama needs a tight radius to avoid nearby settlements');
assert.match(app, /query:\s*r\.query\s*\|\|/, 'explorer should use the index query');
assert.match(app, /staticSlug:\s*r\.slug/, 'explorer should preserve the exact static dataset slug');
assert.match(app, /p\.sources/, 'owner-run cards should expose their research sources');
assert.match(app, /area\.note/, 'walk cards should expose curated family notes');
assert.match(app, /area\.sources/, 'walk cards should expose their research sources');
assert.match(app, /area\.alert/, 'walk cards should expose recent condition warnings');

assert.equal(neaPotideaWalk.result.areas.length, 5, 'Nea Potidea should keep all mapped walk areas');
assert.match(neaPotideaWalk.result.areas[0].alert || '', /7 Aug 2026/,
  'Nea Potidea should retain the dated beach-maintenance warning');
for (const area of neaPotideaWalk.result.areas) {
  assert.doesNotMatch(area.label, /^(Waterfront \/ beach strip|Walkable area)$/,
    'Nea Potidea walk areas should have useful place names');
  assert.ok(area.note, `${area.label} needs a family-oriented note`);
  assert.ok(Array.isArray(area.sources) && area.sources.length > 0,
    `${area.label} needs at least one research source`);
}

for (const entry of greek) {
  assert.match(entry.query || '', /Greece/i, `${entry.slug} needs an unambiguous live query`);
  for (const folder of ['gems', 'walk']) {
    assert.ok(existsSync(path.join(root, folder, `${entry.slug}.json`)),
      `${folder}/${entry.slug}.json should exist`);
  }

  const walk = JSON.parse(readFileSync(path.join(root, 'walk', `${entry.slug}.json`), 'utf8'));
  const km = distanceKm(entry.lat, entry.lon, Number(walk.place.lat), Number(walk.place.lon));
  assert.ok(km <= 10, `${entry.slug} walk payload is ${Math.round(km)} km from its index coordinate`);
  if (entry.screeningRadiusKm) {
    for (const area of walk.result.areas) {
      const areaKm = distanceKm(entry.lat, entry.lon, area.center[0], area.center[1]);
      assert.ok(areaKm <= entry.screeningRadiusKm + 0.25,
        `${entry.slug} includes ${area.label} at ${areaKm.toFixed(1)} km`);
    }
  }
}

console.log(`validated static routing and geocoding for ${greek.length} Greek localities`);
