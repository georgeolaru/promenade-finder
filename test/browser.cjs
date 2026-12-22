// Run against an HTTP server with Playwright available on NODE_PATH.
// Tests never submit feedback, start agent jobs or issue live geocoding requests.
const { chromium, webkit } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const guide = process.env.PF_URL || 'http://127.0.0.1:8347/';
const output = process.env.PF_CAPTURES;
const capture = async (p, key) => {
  if (!output) return;
  fs.mkdirSync(output, { recursive: true });
  await p.waitForFunction(() => {
    const tiles = Array.from(document.querySelectorAll('#map canvas.leaflet-tile'));
    return tiles.length && tiles.every((c) => c.classList.contains('leaflet-tile-loaded'));
  });
  await p.screenshot({ path: output + '/' + key + '.png' });
};
async function run(driver, width, height) {
  const b = await driver.launch();
  const id = driver.name() + '-' + width;
  try {
    const p = await b.newPage({
      viewport: { width, height },
      hasTouch: width < 600,
      geolocation: { latitude: 47.16, longitude: 27.58 },
      permissions: ['geolocation'],
    });
    p.setDefaultTimeout(7500);
    const errors = [],
      calls = [];
    p.on('pageerror', (err) => errors.push(err.message));
    await p.route('**/feedback?*', (r) => r.fulfill({ json: { ok: true } }));
    await p.route('**/nominatim.openstreetmap.org/**', (r) => {
      const url = new URL(r.request().url());
      calls.push(url.pathname);
      if (url.pathname === '/reverse')
        return r.fulfill({ json: { address: { city: 'Iași', country: 'România' } } });
      return r.fulfill({
        json:
          url.searchParams.get('q') === 'Missing'
            ? []
            : [
                {
                  lat: 45,
                  lon: 24,
                  osm_type: 'node',
                  addresstype: 'village',
                  display_name: 'Testville, România',
                  boundingbox: [44.99, 45.01, 23.99, 24.01],
                },
              ],
      });
    });
    let requests = 0;
    await p.route('**/interpreter', (r) => {
      requests++;
      return requests === 1 ? r.fulfill({ status: 503 }) : r.fulfill({ json: { elements: [] } });
    });
    const $ = (s) => p.locator(s);
    const see = (s) => $(s).first().waitFor();
    const click = (s) => $(s).first().click();
    const action = (s) => click('[data-action="' + s + '"]');
    const count = async (s, n) => assert.equal(await $(s).count(), n, id + ' ' + s);
    const search = async (term) => {
      await $('#q').fill(term);
      await $('#q').press('Enter');
    };
    const screen = async (key) => {
      const over = await p.evaluate(() =>
        [document.documentElement, document.querySelector('#panel-content')].map(
          (e) => e.scrollWidth - e.clientWidth
        )
      );
      assert.ok(Math.max(...over) <= 1, key + ' overflow ' + over);
      await capture(p, id + '-' + key);
    };
    await p.goto(guide);
    await see('.row');
    await count('.outing', 4);
    await count('.guide-pin.route:visible', 4);
    await count('.route-line', 4);
    await count('.guide-pin.walk', 0);
    assert.ok(
      await $('.route-filters').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      id + ' clipped filters'
    );
    assert.equal(await $('h1').innerText(), 'Iași');
    await p.waitForFunction(() =>
      Array.from(document.querySelectorAll('#map canvas')).some(
        (c) => c.width >= 256 && c.getContext('2d').getImageData(85, 85, 1, 1).data[3]
      )
    );
    await p.evaluate(() => document.fonts.ready);
    await screen('guide');
    await click('[data-value=timer]');
    await count('.outing', 2);
    await count('.route-line', 2);
    await click('[data-value=play]');
    await count('.outing', 2);
    await count('.outing[data-id=copou]', 1);
    await click('[data-action=filter][data-value=""]');
    for (const [route, n] of [
      ['inghetata', 3],
      ['copou', 3],
      ['la-pas', 4],
      ['ciric', 3],
    ]) {
      if (route === 'inghetata') await click('.guide-pin.gelato i');
      else await click('.row[data-id="' + route + '"] .result');
      await see('.itinerary');
      await count('.guide-pin.step:visible', n);
      await count('.timeline li', n);
      await count('.route-line', 1);
      const points = await $('.guide-pin.step').evaluateAll((nodes) =>
        nodes.map((el) => {
          const { x, y, width, height } = el.getBoundingClientRect();
          return [
            x + width / 2,
            y + height / 2,
            el.contains(document.elementFromPoint(x + width / 2, y + height / 2)),
          ];
        })
      );
      assert.ok(
        points.every((p) => p[2]),
        route + ' inaccessible pin at ' + JSON.stringify(points)
      );
      assert.equal(new URL(p.url()).searchParams.get('item'), route);
      const href = new URL(await $('.itinerary .links .primary').getAttribute('href'));
      assert.equal(href.searchParams.get('travelmode'), 'walking');
      assert.ok(href.searchParams.has('origin') && href.searchParams.has('destination'));
      assert.equal(href.searchParams.get('waypoints').split('|').length, n - 2);
      await screen(route);
      if (route === 'inghetata') {
        await action('save');
        await click('#saved');
        await action('reopen');
        await see('.itinerary');
        await click('.guide-pin.step:nth-of-type(2) i');
        await see('[data-action=step][data-value="1"][aria-pressed=true]');
        await click('#fit');
        await count('.guide-pin.step.active', 0);
        await click('[data-action=step][data-value="2"]');
        await see('.guide-pin.active');
        await click('[data-item=e21].place-link');
        await see('h2:text("Cosi Buono")');
        await p.reload();
        await see('h2:text("Cosi Buono")');
        assert.match(await $('.detail').innerText(), /Fântânele/);
        await action('back');
        await see('.itinerary');
        await see('[data-action=save][aria-pressed=true]');
        await action('save');
      }
      if (route === 'copou') {
        await see('.tip a[href*="botanica.uaic.ro"]');
        await click('[data-item=botanica]');
        await see('h2:text("Grădina Botanică")');
        await action('back');
      }
      await action('back');
    }
    await click('[data-action=tab][data-value=walk]');
    await count('.row', 14);
    await count('.guide-pin.walk', 14);
    await p.reload();
    await see('.row[data-id=w0]');
    await count('.row', 14);
    await screen('walks');
    await click('[data-value=play]');
    await count('.row', 4);
    assert.match(await $('.row').first().innerText(), /Expoziției/);
    await click('[data-action=filter][data-value=""]');
    await action('save');
    await click('#saved');
    await see('.savedrow');
    await action('reopen');
    await see('.detail');
    await see('.detail .linkrow');
    await click('.detail .linkrow[data-item^=e]');
    await see('.pair');
    const href = new URL(await $('.pair a').getAttribute('href'));
    assert.equal(href.searchParams.get('travelmode'), 'walking');
    assert.ok(href.searchParams.has('origin') && href.searchParams.has('destination'));
    await p.reload();
    await see('.pair');
    await screen('pair');
    await action('back');
    await see('.detail .linkrow');
    await action('back');
    await see('h1');
    await click('#saved');
    await action('unsave');
    await count('.savedrow', 0);
    await action('back');
    if (width < 600) {
      await click('#toggle-map');
      assert.equal(await $('#panel').isVisible(), false);
      await click('#toggle-map');
      await click('#grip');
      await see('.row');
      assert.equal(await $('body').getAttribute('data-sheet'), 'list');
      await click('#grip');
    }
    await click('[data-action=tab][data-value=eat]');
    await count('.row', 24);
    await click('[data-action=filter][data-value=gelato]');
    await count('.row', 2);
    await count('.row[data-id=e23]', 1);
    await click('[data-action=filter][data-value=coffee]');
    assert.ok((await $('.row').count()) > 1);
    await click('.row[data-id=e0] .result');
    await see('.detail');
    assert.match(await $('.detail').innerText(), /Dana și Silviu/);
    await screen('cafe');
    await click('#explore');
    await see('.directory');
    await count('.directory .linkrow', 41);
    await click('[data-value="Grecia"]');
    await count('.directory .linkrow', 16);
    await screen('directory');
    await $('.directory .linkrow').filter({ hasText: 'Nea Potidea' }).click();
    await see('h1:text("Nea Potidea")');
    await action('choose');
    await see('.alert');
    await screen('potidea');
    assert.ok((await $('.detail a').count()) >= 8);
    await $('#q').fill('piatra nea');
    await click('#opt0');
    await see('h1:text("Piatra Neamț")');
    await count('.row', 3);
    await screen('piatra');
    await search('iasi; Roman; Sibiu');
    await see('.stops');
    await count('.stops .chip', 3);
    await click('.stops [data-value="2"]');
    await see('h1:text("Sibiu")');
    await action('remove');
    await count('.stops .chip', 2);
    await click('#fit');
    await click('#layer-eat');
    await count('.guide-pin.eat', 0);
    await search('Jurilovca');
    await see('h1:text("Jurilovca")');
    await count('.row', 5);
    assert.deepEqual(calls, [], 'static guides should not geocode');
    await click('#near');
    await see('h1:text("Iași")');
    await search('Missing');
    await see('#status:text("Nu am găsit")');
    await see('h1:text("Iași")');
    await search('Testville');
    await see('h1:text("Testville")');
    assert.equal(requests, 2);
    await see('.empty');
    await p.reload();
    await see('h1:text("Testville")');
    assert.equal(requests, 2);
    await p.goto(guide + '?q=Iasi;Sibiu');
    await see('.stops');
    await count('.stops .chip', 2);
    await p.goto(guide + '?p=Iasi&item=w1');
    await see('h2:text("Piața Eminescu")');
    await action('back');
    await see('.guide-pin.walk');
    await click('.guide-pin.walk:visible i');
    await see('.detail');
    await p.goto(guide + '?p=Iasi&item=la-pas');
    await see('h2:text("Iașiul la pas")');
    await count('.timeline li', 4);
    // Reanalysis can return a different ranking or miss everything. Preserve
    // the published stops and old links, including when loading recent history.
    await p.route('**/nominatim.openstreetmap.org/search?*', (r) =>
      r.fulfill({
        json: [
          {
            lat: 47.16156,
            lon: 27.58378,
            osm_type: 'relation',
            osm_id: 1,
            addresstype: 'city',
            display_name: 'Iași, România',
            boundingbox: [47.11, 47.21, 27.5, 27.65],
          },
        ],
      })
    );
    await p.route('**/interpreter', (r) => r.fulfill({ json: { elements: [] } }));
    await action('back');
    await click('[data-action=tab][data-value=walk]');
    await action('refresh');
    await p.waitForFunction(() =>
      JSON.parse(localStorage.getItem('pf_history_v1') || '[]').some((h) => h.q.startsWith('Iași'))
    );
    await count('.row', 14);
    await p.reload();
    await see('.row[data-id=lapusneanu]');
    await count('.row', 14);
    await click('[data-action=tab][data-value=route]');
    await count('.outing', 4);
    await p.evaluate(() => localStorage.removeItem('pf_history_v1'));
    // Supplementary material is optional. The city still loads if that request fails.
    await p.route('**/walk/iasi-outings.json?*', (r) => r.fulfill({ status: 503 }));
    await p.goto(guide + '?p=Iasi');
    await see('.row[data-id=w0]');
    await count('.row', 5);
    await count('.tabs button', 2);
    assert.deepEqual(errors, []);
    console.log(
      id +
        ' passed · 4 itineraries, directions, stops, guide, map, filters, bookmarks, refresh, saved route, search, multi-stop, legacy links and network fallback'
    );
  } finally {
    await b.close();
  }
}
(async () => {
  for (const [driver, w, h] of [
    [chromium, 1440, 940],
    [webkit, 390, 844],
    [chromium, 320, 660],
  ])
    await run(driver, w, h);
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
