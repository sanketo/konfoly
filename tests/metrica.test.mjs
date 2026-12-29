import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const scripts = html => Array.from(read(html).matchAll(/<script defer src="([^"?]+)(?:\?[^"]*)?"/g), m => m[1]);

function fixture(path = '/', {origin = 'https://konfoly.duckdns.org', telegram = false} = {}) {
  const documentEvents = new EventTarget(), windowEvents = new EventTarget();
  const redirects = [], tags = [];
  const element = () => ({style:{}, dataset:{}, setAttribute(){}, replaceChildren(){}});
  const card = {...element(),dataset:{id:'mentalist',catalog:'/mentalist/?season=0'},
    querySelector(selector) {
      return selector === 'a' ? {pathname:'/mentalist/'} : element();
    }};
  const document = {
    documentElement:element(),
    getElementById:element,
    querySelectorAll: selector => selector === '.cover' ? [card] : [],
    createElement:element,
    head:{append: tag => tags.push(tag)},
    addEventListener: documentEvents.addEventListener.bind(documentEvents)
  };
  const page = new URL(path, origin);
  const context = {
    document, location:{origin:page.origin,pathname:page.pathname,
      search:page.search,hash:page.hash,replace: target => redirects.push(target)},
    URLSearchParams,
    localStorage:{getItem: () => null, setItem(){}},
    matchMedia: () => ({matches:false,addEventListener(){}}),
    addEventListener:windowEvents.addEventListener.bind(windowEvents),
    ...(telegram ? {Telegram:{WebApp:{initData:'test'}}} : {})
  };
  context.window = context;
  const run = script => runInNewContext(read(script),context);
  const boot = () => {
    // Use the entry page's actual defer order, and stop all requests at head.append.
    // These scripts execute in the same context just as in a browser.
    runInNewContext(scripts('index.html').map(read).join('\n'),context);
  };
  const ready = () => documentEvents.dispatchEvent(new Event('DOMContentLoaded'));
  const show = () => windowEvents.dispatchEvent(new Event('pageshow'));
  const calls = () => Array.from(context.ym?.a || [],args => Array.from(args));
  return {context,run,boot,ready,show,calls,redirects,tags};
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
    assert.equal(html.match(/<script defer src="metrica\.js\?v=4"><\/script>/g)?.length,1,url);
    assert.equal(html.match(/metrica\.js\?v=/g)?.length,1,url);
  }
});
