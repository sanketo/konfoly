import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');
const css = read('style.css');
const styleLink = read('scripts/show.html').match(/<link rel="stylesheet" href="style\.css\?v=\d+">/)[0];
const urls = read('sitemap.txt').trim().split(/\r?\n/);
const shows = runInNewContext(['library.js','site-pages.js'].map(read).join('\n')+'\nallShows');
const nav = html => html.match(/<nav class="navigation"[\s\S]*?<\/nav>/)[0];
const tabs = html => nav(html).match(/<a\b[^>]*>[\s\S]*?<\/a>/g);

test('generated pages keep two global tabs and four contextual series tabs',()=>{
  assert.equal(urls.length,36);
  for (const url of urls) {
    const path = new URL(url).pathname;
    const html = read(path.slice(1)+'index.html');
    assert.ok(html.includes(styleLink),url);
    const brand = html.match(/<a href="\/" class="brand"[^>]*>[\s\S]*?<\/a>/);
    assert.ok(brand,url);
    assert.doesNotMatch(brand[0],/data-local-route/);
    assert.match(brand[0],/aria-label="Сериалы — каталог Konfoly"/);
    assert.match(brand[0],/^<a [^>]+><img\b[^>]*alt="Konfoly">/);
    if (path === '/') assert.doesNotMatch(html,/class="back-to-shows"/);
    else assert.match(html,/alt="Konfoly"><\/a><a href="\/" class="back-to-shows" aria-label="К сериалам".*<svg/);
    const [first,...rest] = tabs(html);
    if (path === '/') {
      assert.equal(rest.length,1,url);
      assert.match(first,/<a href="\/" data-landing-view="home" aria-current="page">[\s\S]*Сериалы<\/a>/);
      assert.match(first,/<rect x="3" y="3" width="7" height="7"/);
      assert.match(rest[0],/href="\/\?view=settings" data-landing-view="settings"[\s\S]*Настройки<\/a>/);
      assert.doesNotMatch(nav(html),/data-local-route|landing-resume/);
      assert.match(html,/<div class="landing-navigation"><nav class="navigation"[\s\S]*?<\/nav><a id="landing-resume" class="nav-resume ym-hide-content" hidden>/);
      assert.doesNotMatch(html.match(/<a id="landing-resume"[^>]*>/)[0],/aria-current|href=/);
    } else {
      assert.equal(rest.length,3,url);
      assert.match(rest[0],/data-local-route="catalog"[\s\S]*Эпизоды<\/a>/);
      assert.match(rest[1],/data-local-route="watch"[\s\S]*Плеер<\/a>/);
      assert.match(rest[2],/data-local-route="settings"[\s\S]*Настройки<\/a>/);
      const show = shows.find(s => path.startsWith('/'+s.id+'/'));
      assert.ok(show,url);
      assert.ok(first.startsWith('<a href="'+show.homePath+'" data-local-route="home">'),url);
      assert.match(first,/<circle cx="12" cy="12" r="9"\/>[\s\S]*О сериале<\/a>/);
    }
  }
});

test('header shows only the linked logo and continuation uses the catalogue palette',()=>{
  assert.doesNotMatch(css,/\.brand-catalog/);
  assert.match(css,/\.landing \.landing-navigation \.nav-resume\{[\s\S]*?--resume-color:var\(--primary\);[\s\S]*?--resume-ink:var\(--on-primary\)/);
  assert.doesNotMatch(css,/--resume-tint|var\(--resume-accent/);
});

test('idle playback and error actions use current primary/tonal colors; mono uses local surface contrast',()=>{
  assert.match(css,/\.screen-empty \.filled\{background:var\(--primary\);color:var\(--on-primary\)\}/);
  assert.match(css,/\.screen-empty \.tonal\{background:var\(--tonal\);color:var\(--on-tonal\)\}/);
  assert.match(css,/\[data-player-style=mono\] \.screen-empty \.filled\{background:var\(--text\);color:var\(--surface\)\}/);
  assert.match(css,/\[data-player-style=mono\] \.screen-empty \.tonal\{background:var\(--high\);color:var\(--text\)\}/);
  assert.doesNotMatch(css,/\.screen-empty button\{background:/);
  assert.doesNotMatch(css,/\[data-series=grimm\] \.screen-empty/);
  const playback = read('playback.js');
  assert.match(playback,/make\('button','filled',title\)/);
  assert.match(playback,/screenAction\('Повторить'/);
  assert.match(playback,/make\('button','tonal','Выбрать источник'\)/);
});

test('season decoration stays ambient and never adds glyphs to page headings',()=>{
  assert.doesNotMatch(css,/--motif|[❄✧✿☀❦]/);
  assert.doesNotMatch(css,/\.page-title::(?:before|after)\s*\{/);
  for (const [season,color] of [['winter','#79bada'],['holiday','#e7ad45'],['spring','#df85ad'],['summer','#e29b26'],['autumn','#cb7139']]) {
    assert.ok(css.includes('[data-season='+season+']{--season-ink:'+color+'}'));
  }
  assert.match(css,/:is\(\[data-season=spring\],\[data-season=autumn\]\) \.snowflake\{\s*background:var\(--season-ink\)/);
  assert.match(css,/\.snow-field\{position:fixed;inset:0;/);
});

test('mobile-only sticky header uses blur with fallback',()=>{
  assert.match(css,/@media\(max-width:899px\)\{\s*\.top\{position:sticky;top:var\(--safe-top\);z-index:9;background:var\(--surface\)\}/);
  assert.match(css,/@media\(max-width:899px\)\{\s*\.top\{background:color-mix\(in srgb,var\(--surface\) 79%,transparent\);-webkit-backdrop-filter:blur\(16px\);backdrop-filter:blur\(16px\)\}/);
  assert.match(css,/@media\(prefers-reduced-transparency:reduce\)\{[\s\S]*?\.top\{background:var\(--surface\);-webkit-backdrop-filter:none;backdrop-filter:none\}/);
});

test('spoiler details remain collapsed unless explicitly enabled, empty descriptions remain hidden',()=>{
  const {createViewerStore} = runInNewContext(['providers.js','viewer-store.js'].map(read).join('\n')+'\n({createViewerStore})');
  const item={season:1,episode:1};const catalog={seriesId:'mentalist',key:()=>'1:1',byId:new Map([['1:1',item]]),counts:[1]};
  for (const spoilers of [undefined,false,true]) {
    const values=spoilers===undefined?{}:{'konfoly-appearance-v1':{spoilers}};
    const store=createViewerStore({catalog,episodes:[item],providers:[{id:'native'}],rates:[1],read:k=>values[k]||{},write(){},readLast:()=>null,writeLast(){},onSave(){}});
    assert.equal(store.preferences.spoilers,spoilers===true);
  }
  assert.match(read('scripts/show.html'),/<details class="watch-description plot-details" id="episode-plot" hidden>/);
  assert.match(read('app.js'),/plot\.hidden = !paragraphs\.length && !reason/);
  assert.match(read('app.js'),/description\.hidden = !description\.textContent/);
});
