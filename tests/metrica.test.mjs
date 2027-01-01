import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const scripts = html => Array.from(read(html).matchAll(/<script defer src="([^"?]+)(?:\?[^"]*)?"/g), m => m[1]);

function fixture(path = '/', {origin = 'https://konfoly.duckdns.org', telegram = false, savedLaunch = false, missingScripts = []} = {}) {
  const documentEvents = new EventTarget(), windowEvents = new EventTarget();
  const redirects = [], tags = [];
  const nodes = new Map();
  const element = () => ({style:{getPropertyValue(){return ''},setProperty(){}}, dataset:{}, attributes:{},
    setAttribute(name,value){this.attributes[name]=value;}, removeAttribute(name){delete this.attributes[name];}, replaceChildren(){}});
  const getElementById = id => {
    if (!nodes.has(id)) nodes.set(id,element());
    return nodes.get(id);
  };
  const landingViews = ['home','settings'].map(landingView=>({...element(),dataset:{landingView}}));
  const card = {...element(),dataset:{id:'mentalist',catalog:'/mentalist/?season=0'},
    querySelector(selector) {
      return selector === 'a' ? {pathname:'/mentalist/'} : element();
    }};
  const document = {
    documentElement:element(),
    getElementById,
    querySelectorAll: selector => selector === '.cover' ? [card] : selector === '[data-landing-view]' ? landingViews : [],
    createElement:element,
    head:{append: tag => tags.push(tag)},
    addEventListener: documentEvents.addEventListener.bind(documentEvents)
  };
  const page = new URL(path, origin);
  const context = {
    document, location:{origin:page.origin,pathname:page.pathname,href:page.href,
      search:page.search,hash:page.hash,replace: target => redirects.push(target)},
    URL, URLSearchParams, setTimeout(){}, clearTimeout(){}, scrollTo(){},
    history:{pushState(_state,_title,url){const next = new URL(url); Object.assign(context.location,{href:next.href,pathname:next.pathname,search:next.search,hash:next.hash});}},
    localStorage:{getItem: () => null, setItem(){}},
    sessionStorage:{getItem: key => key === 'mentalist-tg-launch' && savedLaunch ? '1' : null},
    matchMedia: () => ({matches:false,addEventListener(){}}),
    addEventListener:windowEvents.addEventListener.bind(windowEvents),
    ...(telegram ? {Telegram:{WebApp:{initData:'test'}}} : {})
  };
  context.window = context;
  const run = script => runInNewContext(read(script),context);
  const boot = () => {
    // Use the entry page's actual defer order, and stop all requests at head.append.
    // These scripts execute in the same context just as in a browser.
    runInNewContext(scripts('index.html').filter(script=>!missingScripts.includes(script)).map(read).join('\n'),context);
  };
  const ready = () => documentEvents.dispatchEvent(new Event('DOMContentLoaded'));
  const show = () => windowEvents.dispatchEvent(new Event('pageshow'));
  const calls = () => Array.from(context.ym?.a || [],args => Array.from(args));
  return {context,run,boot,ready,show,calls,redirects,tags,getElementById,landingViews};
}

test('the real homepage defers one clean initial hit on each hostname', () => {
  for (const origin of ['https://konfoly.duckdns.org','https://konfoly.pages.dev']) {
    const f = fixture('/?example=private-test#top',{origin});
    assert.ok(scripts('index.html').includes('metrica.js'));
    f.boot();
    assert.equal(f.calls().length,0);
    f.ready();
    const [init,hit] = f.calls();
    assert.equal(init?.[0],116308016);
    assert.equal(hit?.[0],116308016);
    assert.equal(init?.[1],'init');
    assert.equal(init[2].defer,true);
    assert.deepEqual(hit.slice(1,3),['hit',origin + '/']);
    assert.equal(hit[3].params.screen,'home');
    assert.equal(f.tags.length,1);
    assert.equal(f.tags[0].src,'https://mc.yandex.ru/metrika/tag.js?id=116308016');
    f.context.konfolyMetricaPage('home','/');
    f.show();
    f.ready();
    assert.equal(f.calls().length,2);
    assert.equal(f.tags.length,1);
    assert.equal(f.redirects.length,0);
  }
});

test('a missing optional resume script hides only the CTA; global navigation, settings and clean hits still work', () => {
  const f = fixture('/?view=settings&example=private-test',{missingScripts:['video-progress.js']});
  f.boot();f.ready();
  assert.equal(f.getElementById('landing-resume').hidden,true);
  assert.equal(f.getElementById('settings').hidden,false);
  assert.equal(f.getElementById('landing-catalog').hidden,true);
  assert.equal(f.landingViews[1].attributes['aria-current'],'page');
  assert.equal(typeof f.getElementById('theme').onchange,'function');
  assert.equal(typeof f.getElementById('spoilers').onchange,'function');
  assert.deepEqual(f.calls().filter(args=>args[1]==='hit').map(args=>args[2]),['https://konfoly.duckdns.org/#settings']);
  f.landingViews[0].onclick({button:0,preventDefault(){}});
  assert.equal(f.getElementById('settings').hidden,true);
  assert.equal(f.getElementById('landing-catalog').hidden,false);
  assert.equal(f.getElementById('landing-resume').hidden,true);
  assert.equal(f.landingViews[0].attributes['aria-current'],'page');
  assert.deepEqual(f.calls().filter(args=>args[1]==='hit').map(args=>args[2]),['https://konfoly.duckdns.org/#settings','https://konfoly.duckdns.org/']);
  assert.equal(f.tags.length,1);
});

test('the legacy homepage redirects without recording a spurious landing view', () => {
  for (const path of ['/#watch/1/1','/#catalog','/#settings','/#tgWebAppVersion=7',
    '/?tgWebAppStartParam=s1e1']) {
    const f = fixture(path);
    f.boot();
    f.ready();
    assert.equal(f.redirects[0],'/mentalist/home/' + path.slice(1));
    assert.equal(f.calls().length,0);
    assert.equal(f.tags.length,0);
  }
});

test('Telegram Mini App markers still opt out of the landing hit', () => {
  for (const [path,options] of [['/?miniapp=1',{}],['/?tgWebAppData=private-test',{}],
    ['/#other&tgWebAppVersion=7',{}],['/',{telegram:true}]]) {
    const f = fixture(path,options);
    f.boot();
    f.ready();
    assert.equal(f.calls().length,0);
    assert.equal(f.tags.length,0);
  }
});

test('series pages keep explicit route hits and same-route deduplication', () => {
  const f = fixture('/grimm/');
  f.run('metrica.js');
  f.ready();
  assert.equal(f.calls().length,0); // No global automatic homepage hit on series pages.
  f.context.konfolyMetricaPage('home','/grimm/');
  f.context.konfolyMetricaPage('home','/grimm/');
  f.context.konfolyMetricaPage('catalog','/grimm/season/1/');
  assert.deepEqual(f.calls().map(args => args[1]),['init','hit','hit']);
  assert.ok(f.calls().every(args => args[0] === 116308016));
  assert.equal(f.tags[0].src,'https://mc.yandex.ru/metrika/tag.js?id=116308016');
  assert.deepEqual(f.calls().slice(1).map(args => args[2]),[
    'https://konfoly.duckdns.org/grimm/','https://konfoly.duckdns.org/grimm/season/1/'
  ]);
  assert.equal(f.tags.length,1);

  const tg = fixture('/grimm/?miniapp=1');
  tg.run('metrica.js');
  tg.context.konfolyMetricaPage('watch','/grimm/season/1/?episode=1');
  assert.equal(tg.calls().length,0);
  assert.equal(tg.tags.length,0);
});

test('all generated public pages load exactly one versioned Metrica entrypoint', () => {
  for (const url of read('sitemap.txt').trim().split('\n')) {
    const html = read(new URL(url).pathname.slice(1) + 'index.html');
    assert.equal(html.match(/<script defer src="metrica\.js\?v=5"><\/script>/g)?.length,1,url);
    assert.equal(html.match(/metrica\.js\?v=/g)?.length,1,url);
  }
});

test('series goals are anonymous IDs, deduplicated and excluded for Mini Apps', () => {
  const f = fixture('/grimm/');
  f.run('metrica.js');
  const goal = id => f.context.konfolyMetricaGoal(id);
  goal('play_intent'); // No event before an initialized page.
  f.context.konfolyMetricaPage('home','/grimm/',true);
  f.context.konfolyMetricaPage('home','/grimm/',true);
  f.context.konfolyMetricaPage('catalog','/grimm/episodes/',true);
  goal('play_intent');
  goal('playback_start');
  goal('playback_error');
  goal('https://example.test/private-token');
  assert.deepEqual(f.calls().filter(args => args[1] === 'reachGoal'),[
    [116308016,'reachGoal','series_open'],
    [116308016,'reachGoal','play_intent'],
    [116308016,'reachGoal','playback_start'],
    [116308016,'reachGoal','playback_error']
  ]);
  f.context.location.search = '?miniapp=1';
  goal('play_intent');
  f.context.location.search = '';
  goal('play_intent');
  assert.equal(f.calls().filter(args => args[1] === 'reachGoal').length,4);

  const tg = fixture('/grimm/?tgWebAppData=private-test');
  tg.run('metrica.js');
  tg.context.konfolyMetricaPage('watch','/grimm/season/1/?episode=1',true);
  tg.context.konfolyMetricaGoal('play_intent');
  assert.equal(tg.calls().length,0);
  assert.equal(tg.tags.length,0);
});

test('Telegram launch exclusion survives removed URL markers and an unloaded SDK', () => {
  for (const [path,options] of [
    ['/grimm/#tgWebAppData=private-test',{}],
    ['/grimm/?miniapp=1',{}],
    ['/grimm/?tgWebAppStartParam=s1e1',{}],
    ['/grimm/',{savedLaunch:true}]
  ]) {
    const f = fixture(path,options);
    f.run('metrica.js');
    f.context.location.search = '';
    f.context.location.hash = '';
    f.context.konfolyMetricaPage('home','/grimm/',true);
    f.context.konfolyMetricaGoal('play_intent');
    assert.equal(f.calls().length,0);
    assert.equal(f.tags.length,0);
  }
  const landing = fixture('/',{savedLaunch:true});
  landing.boot();
  landing.ready();
  assert.equal(landing.calls().length,0);
  assert.equal(landing.tags.length,0);
});

test('availability ranks connected shows before missing sources while keeping favorites within groups',() => {
  const f = fixture();
  const doc = f.context.document;
  const query = doc.querySelectorAll;
  const cards = ['ted-lasso','grimm','mentalist','skins'].map(id => ({
    ...query('.cover')[0],style:{},dataset:{id,available:String(['grimm','mentalist'].includes(id))}
  }));
  doc.querySelectorAll = selector => selector === '.cover' ? cards : query(selector);
  f.context.localStorage.getItem = key => key === 'konfoly-shelf-v1'
    ? JSON.stringify({'ted-lasso':{favorite:true},mentalist:{favorite:true}}) : null;
  f.boot();
  const sort = f.getElementById('sort-mode');
  sort.value = 'available';
  sort.onchange();
  assert.deepEqual(cards.map(card=>card.style.order),['2','1','0','3']);
  sort.value = 'default';
  sort.onchange();
  assert.deepEqual(cards.map(card=>card.style.order),['0','2','1','3']);
});

test('catalogue displays only the personal series score and refreshes it on return',()=>{
  const f = fixture();
  const badge = f.context.document.getElementById('score-fixture');
  const card = f.context.document.querySelectorAll('.cover')[0];
  const query = card.querySelector.bind(card);
  card.querySelector = selector => selector === '.my-score' ? badge : query(selector);
  let score = 8;
  f.context.localStorage.getItem = key => key === 'mentalist-ratings-v1'
    ? JSON.stringify({series:score,'1:1':9}) : null;
  f.boot();
  assert.equal(badge.textContent,'Моя 8/10');
  assert.equal(badge.hidden,false);
  score = undefined;
  f.show();
  assert.equal(badge.hidden,true);
  assert.equal(badge.textContent,'');
});

test('restoring hidden shows preserves favorites and the existing shelf format',()=>{
  const f = fixture();
  const doc = f.context.document;
  const card = doc.querySelectorAll('.cover')[0];
  const saved = {mentalist:{favorite:true,hidden:true}};
  f.context.localStorage.getItem = key => key === 'konfoly-shelf-v1' ? JSON.stringify(saved) : null;
  let updated;
  f.context.localStorage.setItem = (key,value) => {
    if (key === 'konfoly-shelf-v1') updated = JSON.parse(value);
  };
  f.boot();
  assert.equal(card.hidden,true);
  assert.equal(f.getElementById('restore').textContent,'Скрытые сериалы · 1');
  f.getElementById('restore-all').onclick();
  assert.deepEqual(updated.mentalist,{favorite:true,hidden:false});
  assert.equal(card.hidden,false);
  assert.equal(f.getElementById('restore').hidden,true);
});
