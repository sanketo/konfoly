import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const file = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('Grimm opens as a regular page from either shell that can show the home screen', () => {
  for (const path of ['index.html', 'mentalist/index.html', 'mentalist/season/1/index.html']) {
    assert.match(file(path), /<a class="tonal" href="\/grimm\/"[^>]*>Открыть каталог<\/a>/);
    assert.match(file(path), /<script defer src="app\.js\?v=/);
  }
});

test('Grimm has six static seasons with numbered series entries, dates, and no player', () => {
  const overview = file('grimm/index.html');
  const sitemap = file('sitemap.xml');
  assert.match(overview, /6 сезонов · 123 серии/);
  assert.match(sitemap, /<loc>https:\/\/konfoly\.duckdns\.org\/grimm\/<\/loc>/);
  assert.match(sitemap, /<loc>https:\/\/konfoly\.duckdns\.org\/mentalist\/season\/7\/<\/loc>/);
  for (const [index, count] of [22, 22, 22, 22, 22, 13].entries()) {
    const season = index + 1;
    const path = `grimm/season/${season}/`;
    const html = file(path + 'index.html');
    assert.ok(overview.includes(`href="/${path}"`));
    assert.ok(html.includes(`href="/${path}" aria-current="page"`));
    assert.ok(sitemap.includes(`<loc>https://konfoly.duckdns.org/${path}</loc>`));
    assert.doesNotMatch(html, /<(?:script|video|iframe)\b/i);
    const episodeIds = Array.from(html.matchAll(/<li id="episode-(\d+)">/g), match => Number(match[1]));
    assert.deepEqual(episodeIds, Array.from({length:count}, (_, index) => index + 1));
    assert.equal(Array.from(html.matchAll(/<time class="muted" datetime="\d{4}-\d{2}-\d{2}">/g)).length, count);
  }
});
