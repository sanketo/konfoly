import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const scripts = ['grimm-data.js','site-pages.js','catalog.js','routes.js','providers.js','viewer-store.js','telegram-sync.js'];
const {show, episodes, ratings, catalog, chooseRoute, createViewerStore, createTelegramSync} = runInNewContext(
  scripts.map(read).join('\n') + '\n({show:grimmPages, episodes:episodeCatalog, ratings:externalRatingData,' +
  'catalog:createCatalog(episodeCatalog,episodeTitlesRu,importanceCatalog,grimmPages),' +
  'chooseRoute,createViewerStore,createTelegramSync})', {URL, URLSearchParams, setTimeout, clearTimeout});
const url = path => new URL(path,'https://example.org/');
const resolve = (path, start) => chooseRoute(url(path), start, catalog, show);

test('all 123 episodes have distinct metadata, working links and searchable titles', () => {
  assert.deepEqual([...catalog.counts],[22,22,22,22,22,13]);
  assert.equal(episodes.length,123);
  assert.equal(catalog.byId.size,123);
  assert.equal(new Set(episodes.map(item => item.image)).size,123);
  assert.equal(ratings.series.kinopoisk.id,582314);
  assert.equal(ratings.episodeSource,'TVmaze');
  for (const item of episodes) {
    const {season:s,episode:e} = item;
    const title = catalog.visibleTitle(item,false);
    assert.ok(title);
    assert.equal(show.episodeTitle(item),title);
    assert.ok(item.description && item.title && item.airdate);
    assert.ok(ratings.episodes[catalog.key(item)].score > 0);
    assert.equal(show.path(s,e),'/grimm/season/' + s + '/?episode=' + e);
    assert.equal(resolve(show.path(s,e)).item,item);
    assert.equal(resolve(show.path(s) + 'episode/' + e + '/').item,item);
    assert.equal(resolve('/grimm/#watch/' + s + '/' + e).item,item);
    assert.equal(resolve('/grimm/', 's' + s + 'e' + e).item,item);
    assert.equal(catalog.search({query:'S' + s + 'E' + e}).rows[0],item);
    assert.ok(catalog.search({query:title}).rows.includes(item));
    assert.ok(catalog.search({query:item.title}).rows.includes(item));
    assert.match(show.metadata(s,item).title,/^Гримм/);
  }
  assert.equal(catalog.visibleTitle(catalog.byId.get('6:8'),false),'Сын также восстанет');
  assert.equal(catalog.search({query:'S06E13',importantOnly:true}).rows[0],episodes.at(-1));
});

test('Grimm home, catalog and boundary episodes stay in this series', () => {
  for (const path of ['/grimm/', '/grimm/index.html', '/grimm/season/7/', '/mentalist/season/1/?episode=1']) {
    assert.equal(resolve(path).page,'home');
  }
  assert.equal(resolve('/grimm/episodes').season,0);
  assert.equal(resolve('/grimm/episodes/index.html').season,0);
  assert.equal(resolve('/grimm/season/3/?episode=23').season,3);
  assert.equal(resolve('/grimm/season/6/?episode=14').season,6);
  assert.equal(resolve('/grimm/#settings').page,'settings');
  let redirect;
  const location = url('/grimm/season/6/episode/13/?miniapp=1');
  location.replace = target => { redirect = String(target); };
  runInNewContext(read('legacy-episode.js'),{location, URL, URLSearchParams, grimmPages:show});
  assert.equal(redirect,'https://example.org/grimm/season/6/?episode=13&miniapp=1');
});

test('season header uses IMDb episode averages, separate from individual TVmaze scores', () => {
  const {seasonRating,seasonRatingSource} = runInNewContext(
    read('grimm-data.js') + '\n' + read('ratings.js') + '\n({seasonRating,seasonRatingSource})');
  assert.equal(seasonRatingSource,'IMDb');
  assert.equal(seasonRating(2).score,8.2);
  for (const [index,count] of catalog.counts.entries()) {
    const snapshot = seasonRating(index + 1);
    assert.equal(snapshot.count,count);
    assert.equal(snapshot.total,count);
  }
});

test('generated documents expose both shows and ship only the active catalog', () => {
  const sitemap = read('sitemap.txt').trim().split('\n').map(link => new URL(link).pathname);
  assert.equal(new Set(sitemap).size,36);
  for (const path of sitemap.filter(p=>/^\/(grimm|mentalist)\//.test(p))) {
    const html = read(path.slice(1) + 'index.html');
    const grimm = path.startsWith('/grimm/');
    assert.ok(html.includes('data-series="' + (grimm ? 'grimm' : 'mentalist') + '"'));
    assert.equal(html.includes('src="grimm-data.js?'),grimm);
    assert.equal(html.includes('src="episodes.js?'),!grimm);
    assert.ok(!html.includes('series-switch'));
    assert.ok(html.includes('href="/"'));
    assert.ok(html.includes('rel="canonical" href="https://konfoly.duckdns.org' + path + '"'));
    if (!grimm) continue;
    assert.doesNotMatch(html,/Патрик Джейн|ТВ3|mentalist-poster|\/mentalist\/|151 серия/);
    const season = Number(path.match(/season\/(\d+)/)?.[1]);
    const cards = [...html.matchAll(/class="episode-open" href="([^"]+)"/g)].map(([,href]) => href);
    const items = path === show.homePath ? [] : episodes.filter(item => !season || item.season === season);
    assert.deepEqual(cards,Array.from(items,item => show.path(item.season,item.episode)));
  }
});

test('progress advances to season 4, preserves the original store and shares appearance only', () => {
  const personal = {theme:'light',voice:'ТВ3',selected:'namy',template:{url:'https://example.org/old'},season:4,episode:5};
  const oldHistory = {'1:1':{completed:true}};
  const storage = new Map([['mentalist-personal-v1',personal],['mentalist-history-v2',oldHistory]]);
  const read = key => structuredClone(storage.get(key) || {});
  const open = () => createViewerStore({
    catalog,episodes,providers:[{id:'native'}],rates:[1],read,
    write:(key,value) => storage.set(key,structuredClone(value)),
    readLast:() => ({season:3,episode:22,source:'native',voice:'ТВ3',completed:true}),
    onSave(){}
  });
  const a = open();
  assert.equal(a.initial,episodes[0]);
  assert.equal(a.latestView().season,4);
  assert.equal(a.latestView().episode,1);
  assert.equal(a.preferences.theme,'light');
  assert.equal(a.preferences.voice,'auto');
  assert.equal(a.preferences.template,null);
  assert.equal(a.historyFor(episodes[0]).completed,undefined);
  a.preferences.voice = 'Другая студия';
  a.preferences.theme = 'dark';
  a.persist(episodes[1]);
  a.saveViewing({season:1,episode:1,time:40,duration:2450});
  const b = open();
  assert.equal(b.initial,episodes[1]);
  assert.equal(b.preferences.voice,'Другая студия');
  assert.equal(b.historyFor(episodes[0]).time,40);
  assert.deepEqual(read('mentalist-personal-v1'),personal);
  assert.deepEqual(read('mentalist-history-v2'),oldHistory);
  assert.equal(read('konfoly-appearance-v1').theme,'dark');
  assert.equal(read('konfoly-appearance-v1').voice,undefined);
});

test('Telegram sync respects Grimm keys and season limits without uploading source settings', async () => {
  const record = {time:10,duration:1800,updatedAt:1700,source:'custom',url:'https://example.org/video'};
  const values = Object.fromEntries(['mentalist_episode_1_2','grimm_episode_6_13','grimm_episode_6_14','grimm_episode_7_1']
    .map(name => [name,JSON.stringify(record)]));
  const merged = [];
  const sync = createTelegramSync({
    getKeys:done => done(null,Object.keys(values)),
    getItems:(keys,done) => done(null,Object.fromEntries(keys.map(k => [k,values[k]]))),
    getItem:(key,done) => done(null,values[key] || ''),
    setItem:(key,value,done) => {values[key]=value; done(null,true);}
  }, {seriesId:show.id,limits:catalog.counts,onMerge:items=>merged.push(...items),onStatus(){}});
  await sync.pull();
  assert.deepEqual(merged.map(item=>catalog.key(item)),['6:13']);
  sync.queue({...record,season:3,episode:22});
  await sync.flush();
  assert.equal(JSON.parse(values.grimm_episode_3_22).time,10);
  assert.ok(!values.grimm_episode_3_22.includes(record.url));
  assert.equal(values.mentalist_episode_3_22,undefined);
});
