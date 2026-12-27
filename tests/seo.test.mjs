import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync, readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const file = path => new URL('../' + path, import.meta.url);
const read = path => readFileSync(file(path), 'utf8');
const bytes = path => readFileSync(file(path));
const origin = 'https://' + read('CNAME').trim();
const urls = read('sitemap.txt').trim().split('\n');
const {shows,canonicalDocumentPath} = runInNewContext(['library.js','site-pages.js'].map(read).join('\n') + '\n({shows:allShows,canonicalDocumentPath})');
const doc = url => read(new URL(url).pathname.slice(1) + 'index.html');
const canonical = html => [...html.matchAll(/<link rel="canonical" href="([^"]+)"/g)].map(m => m[1]);
const meta = (html,key) => html.match(new RegExp(`<meta (?:name|property)="${key}" content="([^"]+)"`))?.[1];
const schema = html => {
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  assert.equal(blocks.length,1);
  return JSON.parse(blocks[0][1]);
};
const decode = s => s.replace(/&(?:amp|lt|gt|quot|#39);/g,entity => ({'&amp;':'&','&lt;':'<','&gt;':'>','&quot;':'"','&#39;':"'"})[entity]);

test('canonical tags and both sitemap formats identify exactly the same public static documents', () => {
  assert.equal(urls.length,36);
  assert.equal(new Set(urls).size,urls.length);
  assert.deepEqual([...read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]),urls);
  assert.ok(read('robots.txt').includes('Sitemap: '+origin+'/sitemap.xml'));
  const titles = new Set(), descriptions = new Set();
  for (const url of urls) {
    const parsed = new URL(url),html = doc(url);
    assert.equal(parsed.origin,origin);assert.equal(parsed.search,'');assert.equal(parsed.hash,'');
    assert.deepEqual(canonical(html),[url]);
    assert.doesNotMatch(html,/<meta name="robots"[^>]*noindex/i,url);
    const title = html.match(/<title>(.*?)<\/title>/)?.[1];
    const description = meta(html,'description');
    assert.ok(title && description,url);
    assert.equal(meta(html,'og:title'),title,url);assert.equal(meta(html,'og:description'),description,url);
    assert.equal(meta(html,'og:site_name'),'Konfoly',url);assert.equal(meta(html,'og:url'),url,url);
    assert.equal(meta(html,'og:locale'),'ru_RU',url);
    const image = new URL(decode(meta(html,'og:image')));
    assert.equal(image.origin,origin);assert.ok(existsSync(file(image.pathname.slice(1))),url);
    titles.add(title);descriptions.add(description);
  }
  assert.equal(titles.size,urls.length);assert.equal(descriptions.size,urls.length);
  assert.match(read('404.html'),/<meta name="robots" content="noindex">/);
});

test('all 36 sitemap documents can be discovered through ordinary HTML anchors from home',() => {
  const known = new Set(urls),queue=[origin+'/'],visited=new Set();
  while (queue.length) {
    const url=queue.shift();if(visited.has(url)) continue;visited.add(url);
    for (const [,value] of doc(url).matchAll(/<a\b[^>]*?href="([^"]+)"[^>]*>/g)) {
      const target = new URL(decode(value),origin+'/');
      if(target.origin!==origin) continue;
      // Query/hash states are served by the underlying static document.
      const targetDocument=origin+target.pathname.replace(/\/index\.html$/,'/');
      assert.ok(known.has(targetDocument),`${url} -> ${value}`);
      if (!visited.has(targetDocument)) queue.push(targetDocument);
    }
  }
  assert.deepEqual([...visited].sort(),[...urls].sort());
});

test('direct query, hash and index.html views retain the HTML document canonical for every series',() => {
  for (const show of shows) {
    const paths = show.queryRoutes
      ? [show.homePath, ...[0,...show.counts.map((_,i)=>i+1)].map(s=>show.path(s)), ...show.counts.map((_,s)=>show.path(s+1,1))]
      : [show.homePath, show.catalogPath, ...show.counts.map((_,s)=>show.path(s+1)), ...show.counts.map((_,s)=>show.path(s+1,1))];
    for (const path of paths) for (const host of [origin,'https://konfoly.pages.dev']) {
      const url = new URL(path,host),served = origin+url.pathname;
      url.searchParams.set("tracking","value");url.hash="#watch";
      assert.ok(urls.includes(served),path);
      for (const candidate of [url.pathname,url.pathname+'index.html',url.pathname.slice(0,-1)]) {
        const result = origin+canonicalDocumentPath(candidate,show);
        assert.equal(result,canonical(doc(served))[0],`${host}${path}`);
      }
    }
  }
});

test('route uses the physical-document canonical, never a playback URL or episode query', () => {
  // Execute the exact canonical block that runs in app.js using a minimal DOM.
  const block = read('app.js').match(/const canonicalUrl = [\s\S]*?if \(canonical\.href !== canonicalUrl\) canonical\.href = canonicalUrl;/)?.[0];
  assert.ok(block);
  for (const show of shows) {
    const canonical={href:origin+show.homePath};
    const location=new URL(show.path(1,1),'https://konfoly.pages.dev');
    runInNewContext(block,{canonicalDocumentPath,canonical,URL,location,series:show});
    assert.equal(canonical.href,origin+location.pathname,show.id);
  }
});

test('homepage has a single website identity and catalogue markup matching visible content',() => {
  const home=doc(origin+'/'),root=schema(home);
  assert.equal(root['@context'],'https://schema.org');
  const site=root['@graph'].find(item=>item['@type']==='WebSite');
  assert.equal(site.name,'Konfoly');assert.equal(site.url,origin+'/');
  const list=root['@graph'].find(item=>item['@type']==='CollectionPage').mainEntity;
  assert.equal(list.numberOfItems,shows.length);
  assert.deepEqual(list.itemListElement.map(item=>item.url),Array.from(shows,show=>origin+show.homePath));
  assert.equal(home.match(/<title>Konfoly — каталог сериалов<\/title>/g)?.length,1);
  assert.ok(meta(home,'description')?.startsWith('Konfoly — каталог сериалов'));
  assert.ok(!home.split('</head>')[1].includes(meta(home,'description')));
  assert.match(home,/<h1 class="page-title">Сериалы<\/h1><div class="covers">/);
  assert.match(home,/<small>2006–2013<\/small>\s+<small>8 сезонов · 96 серий<\/small>/);
  assert.match(home,/<a class="skip" href="\/#content">К содержанию<\/a>/);
  assert.match(home,/<main id="content">/);
});

test('each show uses its own TVSeries schema and legacy catalog pages describe the actual lists', () => {
  for (const show of shows) {
    const item=schema(doc(origin+show.homePath));
    assert.equal(item['@type'],'TVSeries');assert.equal(item.name,show.name);assert.equal(item.alternateName,show.original);
    assert.equal(item.description,show.synopsis);assert.equal(item.numberOfSeasons,show.counts.length);
    assert.equal(item.numberOfEpisodes,show.total());assert.equal(item.url,origin+show.homePath);
    assert.equal(new URL(item.image).pathname,new URL(show.poster,origin+'/').pathname);
    if(show.queryRoutes) continue;
    for (let season=0;season<=show.counts.length;season++) {
      const url=origin+show.path(season),html=doc(url),collection=schema(html),list=collection.mainEntity;
      assert.equal(collection['@type'],'CollectionPage');assert.equal(collection.url,url);
      assert.equal(collection.about.name,show.name);assert.equal(list['@type'],'ItemList');
      const count=season?show.counts[season-1]:show.total();
      assert.equal(list.numberOfItems,count);assert.equal(list.itemListElement.length,count);
      assert.equal(html.match(/class="episode-card"/g)?.length,count);
      for (const [i,entry] of list.itemListElement.entries()) {
        assert.equal(entry.position,i+1);assert.ok(html.includes('href="'+entry.url.slice(origin.length)+'"'));
      }
    }
  }
});

test('responsive cover variants exist, match exact current artwork, and do not replace original detail posters',() => {
  const home=doc(origin+'/'),manifest=JSON.parse(read('assets/covers/manifest.json'));
  let originalBytes=0,smallBytes=0;
  for (const show of shows) {
    const item=manifest[show.id];assert.equal(item.source,show.poster);
    const original=bytes(show.poster.split('?')[0]);originalBytes+=original.length;
    assert.equal(createHash('sha256').update(original).digest('hex'),item.sha256);
    const variants=item.variants;assert.equal(variants.length,2);
    assert.equal(variants[0].width,320);assert.ok(variants[1].width>=620&&variants[1].width<=640);
    for(const entry of variants){
      const b=bytes(entry.path);assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.toString('ascii',8,12),'WEBP');
      assert.ok(home.includes(`${entry.path} ${entry.width}w`),show.id);
    }
    smallBytes+=bytes(variants[0].path).length;
    assert.ok(doc(origin+show.homePath).includes(`src="${show.poster}"`),show.id);
  }
  assert.ok(smallBytes < originalBytes * .2,`${smallBytes}/${originalBytes}`);
  assert.equal(home.match(/fetchpriority="high"/g)?.length,1);
  assert.equal(home.match(/loading="lazy"/g)?.length,shows.length-1);
  const icon=bytes('favicon.ico');assert.equal(icon.readUInt16LE(0),0);assert.equal(icon.readUInt16LE(2),1);assert.equal(icon.readUInt16LE(4),4);
  assert.ok(home.includes('href="/favicon.ico"'));assert.ok(home.includes('href="/assets/konfoly-icon.png"'));
});
