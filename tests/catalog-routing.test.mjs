import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

// Execute the same classic scripts that GitHub Pages loads, without a DOM.
const source = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const scripts = ['episodes.js', 'episode-titles-ru.js', 'importance.js', 'site-pages.js',
  'catalog.js', 'routes.js'].map(source).join('\n');
const {episodes, catalog, pages, chooseRoute, navigationUrl, createCatalog} = runInNewContext(
  scripts + '\n({episodes:episodeCatalog, pages:mentalistPages, chooseRoute, navigationUrl, createCatalog,' +
  'catalog:createCatalog(episodeCatalog, episodeTitlesRu, importanceCatalog)})',
  {URL, URLSearchParams}
);
const url = path => new URL(path, 'https://example.org');
const resolve = (path, start) => chooseRoute(url(path), start, catalog);

test('all 151 canonical, legacy, hash and Telegram routes resolve to the same records', () => {
  assert.equal(catalog.byId.size, 151);
  assert.equal(episodes.length, 151);
  for (const item of episodes) {
    const {season:s, episode:e} = item;
    const start = 's' + s + 'e' + e;
    for (const result of [
      resolve(pages.path(s,e)),
      resolve(pages.path(s) + 'episode/' + e + '/?episode=999'),
      resolve('/#watch/' + s + '/' + e),
      resolve('/', start), resolve('/#tgWebAppVersion=7', start)
    ]) {
      assert.equal(result.page, 'watch');
      assert.equal(result.item, item);
    }
    for (const query of [start.toUpperCase(), s + '×' + e, s + ':' + e]) {
      const {rows} = catalog.search({query});
      assert.equal(rows.length, 1);
      assert.equal(rows[0], item);
    }
  }
});

for (const [path, page, season] of [
  ['/', 'home'], ['/index.html#content','home'], ['/mentalist','catalog',0],
  ['/mentalist/index.html','catalog',0], ['/mentalist/season/7','catalog',7],
  ['/mentalist/season/1/index.html#content','catalog',1],
  ['/mentalist/season/7/?episode=14','catalog',7],
  ['/mentalist/season/1/?episode=0','catalog',1],
  ['/mentalist/season/0/','home'], ['/mentalist/season/8/','home'],
  ['/#watch','watch'], ['/#settings','settings'], ['/#catalog','catalog'],
  ['/#watch/7/14','home'], ['/#bogus','home']
]) {
  test('route ' + path, () => {
    const result = resolve(path);
    assert.equal(result.page, page);
    assert.equal(result.season, season);
    assert.ok(!result.item);
  });
}

test('explicit navigation takes precedence over Telegram start', () => {
  assert.equal(resolve('/#settings','s1e3').page, 'settings');
  assert.equal(resolve('/#watch/1/2','s1e3').item.episode, 2);
  assert.equal(resolve('/mentalist/season/7/?episode=13','s1e3').item.season, 7);
  assert.equal(resolve('/','s7e14').page, 'home');
  assert.equal(resolve('/','bad').page, 'home');
});

test('navigation replaces episode and keeps repeated launch parameters', () => {
  const next = navigationUrl(pages.path(2,3), url('/?episode=1&miniapp=1&tag=a&tag=b'));
  assert.equal(next.search, '?episode=3&miniapp=1&tag=a&tag=b');
});

test('404 legacy redirect preserves the launch context and rejects missing episodes', () => {
  function redirect(path) {
    const location = url(path);
    let target;
    location.replace = value => { target = String(value); };
    runInNewContext(source('legacy-episode.js'), {
      location, episodeCatalog:episodes, mentalistPages:pages, URL, URLSearchParams
    });
    return target;
  }
  assert.equal(redirect('/mentalist/season/2/episode/3/?episode=4&miniapp=1'),
    'https://example.org/mentalist/season/2/?episode=3&miniapp=1');
  assert.equal(redirect('/mentalist/season/7/episode/14/'), undefined);
});

test('exact code, Cyrillic/Latin separators, numbers and boundaries', () => {
  for (const query of ['S02E03',' s02 e03 ','2×3','2:3','2x3','2 х 3','серия 03','3']) {
    const {rows,total} = catalog.search({query, season:2});
    assert.equal(total,23);
    assert.equal(rows.length,1);
    assert.equal(rows[0].episode,3);
  }
  for (const query of ['0','S01E00','7:14','8:1','несуществующий запрос']) {
    assert.equal(catalog.search({query}).rows.length,0);
  }
  assert.equal(catalog.search({query:'1'}).rows.length,7);
  assert.equal(catalog.search({query:' '}).rows.length,151);
});

test('other-season matches respect both filters and changes to history and overrides', () => {
  const options = {season:1, query:'2:3', importantOnly:true, unwatchedOnly:true,
    history:{}, overrides:{'2:3':'important'}};
  assert.equal(catalog.search(options).rows.length,0);
  assert.equal(catalog.search(options).otherCount,1);
  options.history['2:3'] = {completed:true};
  assert.equal(catalog.search(options).otherCount,0);
  options.history['2:3'].completed = false;
  options.overrides['2:3'] = 'ordinary';
  assert.equal(catalog.search(options).otherCount,0);
  options.overrides['2:3'] = 'key';
  options.season = 2;
  assert.equal(catalog.search(options).rows.length,1);
});

test('spoiler titles stay hidden in both languages while descriptions remain searchable', () => {
  const item = {season:6,episode:8,title:'Secret',description:'Зелёный свет'};
  const titles = [];
  titles[5] = [];
  titles[5][7] = 'Тайна';
  const local = createCatalog([item], titles, {});
  for (const query of ['тайна','SECRET']) {
    assert.equal(local.search({query}).rows.length,0);
    assert.equal(local.search({query,spoilers:true}).rows.length,1);
  }
  assert.equal(local.search({query:'ЗЕЛЕНЫЙ'}).rows.length,1);
});

test('favorites intersect with search, season and viewing state', () => {
  const favorites = {'1:2':true,'2:2':true,'2:3':true};
  const options = {shelf:'saved',favorites,query:'2',season:2};
  assert.equal(catalog.search(options).rows[0].season,2);
  assert.equal(catalog.search(options).otherCount,1);
  const filtered = catalog.search({...options,history:{'2:2':{completed:true}},unwatchedOnly:true});
  assert.equal(filtered.rows.length,0);
  assert.equal(filtered.otherCount,1);
  assert.equal(catalog.search({shelf:'saved'}).rows.length,0);
});

test('in progress excludes finished and invalid records and orders by recency', () => {
  const history = {
    '1:1':{time:100,duration:500,updatedAt:10},
    '1:2':{time:0},'1:3':{time:51,duration:50},'1:4':{time:22,completed:true},
    '2:3':{time:42,updatedAt:20},'2:4':{time:-4},'1:5':{time:Infinity}
  };
  const {rows} = catalog.search({history,shelf:'started'});
  assert.deepEqual(Array.from(rows,catalog.key),['2:3','1:1']);
  assert.equal(catalog.resumeTime(history['2:3']),42);
  assert.equal(catalog.resumeTime(history['1:4']),0);
  assert.equal(catalog.search({}).rows[0].episode,1);
});
