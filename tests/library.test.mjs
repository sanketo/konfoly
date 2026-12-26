import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read = file => readFileSync(new URL('../'+file,import.meta.url),'utf8');
const common = ['library.js','site-pages.js','catalog.js','routes.js','providers.js'].map(read).join('\n');
const shows = runInNewContext(common+'\nallShows');
test('the landing page lists exactly the collection and no switcher',()=>{
  const html = read('index.html');
  assert.equal(shows.length,20);
  assert.equal(new Set(shows.map(s=>s.id)).size,20);
  assert.equal(html.match(/class="cover"/g).length,20);
  assert.doesNotMatch(html,/series-switch|type="search"/);
  for (const show of shows) {
    assert.ok(html.includes('href="'+show.homePath+'"'));
    const page = read(show.homePath.slice(1)+'index.html');
    assert.ok(page.includes('data-series="'+show.id+'"'));
    assert.doesNotMatch(page,/series-switch/);
  }
});
test('all new episode links resolve to the right episode, including after reload',()=>{
  for (const show of shows.filter(s=>s.queryRoutes)) {
    const {episodes,catalog,chooseRoute,nativeIds} = runInNewContext(common+'\n'+read('data/'+show.id+'.js')+
      '\n({episodes:episodeCatalog,catalog:createCatalog(episodeCatalog,episodeTitlesRu,importanceCatalog,show),chooseRoute,nativeIds})',{show,URLSearchParams});
    assert.equal(nativeIds[show.id],show.kp);
    assert.deepEqual([...catalog.counts],[...show.counts]);
    for (const item of episodes) {
      const {pathname,search,hash} = new URL(show.path(item.season,item.episode),'https://example.org');
      assert.equal(chooseRoute({pathname,search,hash},null,catalog,show).item,item);
    }
  }
});
test('Twin Peaks revival uses its own season numbering',async()=>{
  let path;
  const playlist = runInNewContext(common+'\nnativePlaylist',{fetch:async url=>{
    path = url;
    return {ok:true,json:async()=>({items:[{season:1,episode:18,vkId:'test'}]})};
  }});
  await playlist({seriesId:'twin-peaks',season:3,episode:18});
  assert.match(path,/id=843207&aggr=kp&ep=18&sn=1/);
});
