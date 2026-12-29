import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const code = ['episodes.js','catalog.js','providers.js','viewer-store.js','telegram-sync.js']
  .map(file => readFileSync(new URL('../' + file, import.meta.url), 'utf8')).join('\n');
const {episodes, catalog, createViewerStore, createTelegramSync} = runInNewContext(
  code + '\n({episodes:episodeCatalog,catalog:createCatalog(episodeCatalog,[],{}),createViewerStore,createTelegramSync})',
  {setTimeout, clearTimeout}
);
const sample = {season:3, episode:23, time:765, duration:3000, updatedAt:50, source:'native', voice:'ТВ3'};

function fixture(last, settings = {}) {
  const local = new Map([['mentalist-personal-v1',settings]]);
  function open() {
    const sent = [];
    const store = createViewerStore({
      catalog, episodes, providers:[{id:'native'},{id:'file'}], rates:[1,1.5],
      read: key => structuredClone(local.get(key) || {}),
      write: (key,value) => local.set(key,structuredClone(value)),
      readLast: () => last, writeLast: value => { last = value; },
      onSave: value => sent.push(value)
    });
    return {store, local, sent};
  }
  return {...open(), open};
}

test('invalid preferences fall back and unrelated saved keys survive', () => {
  const {store,local} = fixture(null,{theme:'invalid',rate:4,volume:2,season:12,other:true});
  assert.equal(store.initial,episodes[0]);
  assert.equal(store.preferences.rate,1);
  assert.equal(store.preferences.volume,1);
  assert.equal(store.preferences.theme,'auto');
  store.preferences.rate = 1.5;
  store.persist(sample);
  const saved = local.get('mentalist-personal-v1');
  assert.equal(saved.rate,1.5);
  assert.equal(saved.other,true);
  assert.equal(saved.episode,23);
});

test('restore playback memory, preserve other tabs and enqueue only local edits', () => {
  const {store,local,sent} = fixture(sample);
  assert.equal(store.latestView().time,765);
  assert.equal(store.historyFor(sample).time,765);
  local.set('mentalist-history-v2',{'1:1':{completed:true}});
  store.saveViewing({...sample,time:800,updatedAt:60});
  assert.equal(local.get('mentalist-history-v2')['1:1'].completed,true);
  assert.equal(sent.length,1);
  assert.equal(sent[0].time,800);
});

for (const [voice,source,expected] of [
  ['ТВ3','native','4:1'], ['TVShows','native','3:24'], ['ТВ3','file','3:24']
]) {
  test('completed 3:23 with ' + voice + ' / ' + source, () => {
    const {store} = fixture({...sample,completed:true,voice,source});
    assert.equal(catalog.key(store.latestView()),expected);
    assert.equal(store.latestView().time,0);
  });
}

test('end of series, unknown or missing progress', () => {
  for (const last of [null,{...sample,season:8},{...sample,season:7,episode:13,completed:true}]) {
    assert.equal(fixture(last).store.latestView(),null);
  }
});

test('remote updates are ordered, ignore unknown episodes and do not echo', () => {
  const {store,sent} = fixture(sample);
  store.merge([{...sample,time:1,updatedAt:49},{...sample,episode:99,updatedAt:90}]);
  assert.equal(store.latestView().time,765);
  assert.equal(store.historyFor(sample).time,765);
  store.merge([{...sample,time:900,updatedAt:80},{...sample,time:820,updatedAt:60}]);
  assert.equal(store.latestView().time,900);
  assert.equal(store.historyFor(sample).time,900);
  assert.equal(sent.length,0);
});

test('Telegram sync preserves progress persisted by another tab', async () => {
  const {store, local, sent, open} = fixture(null);
  const other = open().store;
  const first = {...sample, season:1, episode:1, time:420, updatedAt:200};
  const second = {...first, episode:2, time:210, updatedAt:220};
  other.saveViewing(first);
  other.saveViewing(second);

  const history = store.viewing;
  const name = 'mentalist_episode_1_1';
  let remote = {...first,time:60,updatedAt:150};
  let uploads = 0;
  const sync = createTelegramSync({
    getKeys: done => done(null,[name]),
    getItems: (_,done) => done(null,{[name]:JSON.stringify(remote)}),
    setItem: (_,__,done) => { uploads++; done(null,true); }
  },{onMerge:store.merge,onStatus(){}});
  await sync.pull();
  remote = {...first,time:75};
  await sync.pull();
  assert.equal(store.viewing,history);
  assert.equal(store.historyFor(first).time,420);
  assert.equal(store.historyFor(second).time,210);
  assert.equal(local.get('mentalist-history-v2')['1:2'].time,210);
  assert.equal(store.latestView(),null);

  remote = {...first,time:500,updatedAt:250};
  await sync.pull();
  await sync.flush();
  assert.equal(store.historyFor(first).time,500);
  assert.equal(store.latestView().time,500);
  assert.equal(sent.length,0);
  assert.equal(uploads,0);

  const third = {...second,episode:3,updatedAt:270};
  other.saveViewing(third);
  assert.equal(other.historyFor(first).time,500);
  assert.equal(other.historyFor(second).time,210);
  assert.equal(other.historyFor(third).time,210);
});

test('CloudStorage adapter sanitizes progress and never uploads source URLs', async () => {
  const {store} = fixture(sample);
  const name = 'mentalist_episode_3_23';
  const remote = {[name]:JSON.stringify({...sample,time:850,updatedAt:60})};
  const sync = createTelegramSync({
    getKeys: done => done(null,Object.keys(remote)),
    getItems: (_,done) => done(null,remote),
    getItem: (key,done) => done(null,remote[key]),
    setItem: (key,data,done) => { remote[key] = data; done(null,true); }
  },{onMerge:store.merge,onStatus(){}});
  await sync.pull();
  assert.equal(store.latestView().time,850);
  sync.queue({...sample,updatedAt:70,time:950,url:'private'});
  await sync.flush();
  assert.equal(JSON.parse(remote[name]).time,950);
  assert.ok(!remote[name].includes('private'));
});

test('season progress separates completed episodes from fractional viewing', () => {
  const {store} = fixture({...sample, time:1500});
  assert.equal(store.seasonProgress().completed,0);
  assert.equal(store.seasonProgress().seasons[2].fraction,0.5/24);
  store.saveViewing({...sample,episode:1,completed:true});
  store.merge([{...sample,episode:2,completed:true,updatedAt:80}]);
  const result = store.seasonProgress();
  assert.equal(result.completed,2);
  assert.equal(result.total,151);
  assert.equal(result.seasons[2].fraction,2.5/24);
  store.saveViewing({...sample,episode:1,completed:false,time:0});
  assert.equal(store.seasonProgress().completed,1);
});

test('empty, invalid and complete histories', () => {
  const {store} = fixture(null);
  assert.ok(store.seasonProgress().seasons.every(s => s.fraction === 0));
  store.saveViewing({...sample,duration:0});
  store.saveViewing({...sample,season:99,completed:true});
  assert.equal(store.seasonProgress().completed,0);
  assert.equal(store.seasonProgress().seasons[2].fraction,0);
  store.merge(episodes.map(({season,episode}) => ({season,episode,updatedAt:100,completed:true})));
  assert.equal(store.seasonProgress().completed,151);
  assert.ok(store.seasonProgress().seasons.every(s => s.fraction === 1));
});

test('quality preference accepts legacy modes and whitelisted provider fields only', () => {
  for (const quality of ['hd','fullhd','mpegFullHdUrl','mpegHighUrl','mpegTinyUrl','mpeg4kUrl']) {
    const {store,local,open}=fixture(null,{quality});
    assert.equal(store.preferences.quality,quality);
    store.persist(sample);
    assert.equal(local.get('mentalist-personal-v1').quality,quality);
    assert.equal(open().store.preferences.quality,quality);
  }
  for (const quality of ['https://private.example/video','mpegOtherUrl','__proto__',['mpegTinyUrl'],null]) {
    const {store,local}=fixture(null,{quality});
    assert.equal(store.preferences.quality,'fullhd');
    store.preferences.quality=quality;
    store.persist(sample);
    assert.equal(local.get('mentalist-personal-v1').quality,'fullhd');
  }
});
