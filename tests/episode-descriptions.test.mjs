import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read = file => readFileSync(new URL('../' + file,import.meta.url),'utf8');
const common = ['library.js','site-pages.js'].map(read).join('\n');
const shows = runInNewContext(common+'\nallShows');
const dataFile = show => show.id === 'mentalist' ? 'episodes.js' : show.id === 'grimm' ? 'grimm-data.js' : `data/${show.id}.js`;
const data = show => runInNewContext(read(dataFile(show))+'\nepisodeCatalog');
const licenseUrl = 'https://creativecommons.org/licenses/by-sa/4.0/';
const wikiUrl = 'https://en.wikipedia.org/w/index.php?title=Twin_Peaks_season_3&oldid=1393033789#Episodes';

test('all 1267 episodes have descriptions; 682 sourced additions retain documented provenance',()=>{
  const counts = {total:0,TVmaze:0,'Wikipedia contributors':0,prior:0,teaser:0};
  for (const show of shows) {
    const episodes = data(show);
    assert.equal(episodes.length,show.total(),show.id);
    const footer = read(show.homePath.slice(1)+'index.html').match(/<footer>[\s\S]*?<\/footer>/)[0];
    const ids = new Set();
    for (const item of episodes) {
      const id = `${show.id}:${item.season}:${item.episode}`;
      assert.ok(item.description?.trim(),id);
      assert.ok(!ids.has(id),id);
      ids.add(id); counts.total++;
      if (!item.descriptionSource) { counts.prior++; continue; }
      const source = item.descriptionSource;
      assert.ok(['TVmaze','Wikipedia contributors'].includes(source.name),id);
      counts[source.name]++;
      assert.equal(source.license,'CC BY-SA 4.0',id);
      assert.equal(source.licenseUrl,licenseUrl,id);
      assert.equal(source.adaptation,'Краткое изложение на русском',id);
      assert.match(source.retrieved,/^\d{4}-\d{2}-\d{2}$/,id);
      assert.ok(footer.includes(licenseUrl),id);
      if (source.name === 'TVmaze') {
        assert.match(source.url,/^https:\/\/www\.tvmaze\.com\/episodes\/\d+(?:\/[^\s]+)?$/,id);
        assert.ok(footer.includes('href="'+show.tvmaze+'/episodes"'),id);
        assert.ok(footer.includes('TVmaze (адаптация на русском)'),id);
      } else {
        assert.equal(show.id,'twin-peaks',id);
        assert.equal(item.season,3,id);
        assert.equal(source.url,wikiUrl,id);
        assert.equal(source.revision,1393033789,id);
        assert.ok(footer.includes(wikiUrl.replaceAll('&','&amp;')),id);
        assert.ok(footer.includes('авторы Википедии (адаптация на русском)'),id);
      }
      if (source.kind === 'official_teaser') {
        counts.teaser++;
        assert.equal(id,'resurrection:2:10');
        assert.equal(item.airdate,'2027-01-01');
      }
    }
  }
  assert.deepEqual(counts,{total:1267,TVmaze:664,'Wikipedia contributors':18,prior:585,teaser:1});
});

test('real card/metadata helpers distinguish the future teaser from ordinary descriptions',()=>{
  const show = shows.find(show=>show.id==='resurrection');
  const episodes = data(show);
  const teaser = episodes.find(item=>item.season===2 && item.episode===10);
  const normal = episodes.find(item=>item.season===2 && item.episode===9);
  const helpers = runInNewContext([common,read(dataFile(show)),
    '({description:episodeDescriptionText,show:allShows.find(show=>show.id==="resurrection")})'].join('\n'));
  assert.equal(helpers.description(teaser),'Анонс: '+teaser.description);
  assert.equal(helpers.description(normal),normal.description);
  assert.equal(helpers.description({description:'  '}),'');
  assert.ok(helpers.show.metadata(2,teaser).description.includes('Анонс: '+teaser.description));
  assert.ok(!helpers.show.metadata(2,normal).description.includes('Анонс:'));
  assert.match(read('app.js'),/const summary = episodeDescriptionText\(item\);/);
});

test('watch description resets attribution when switching episodes and links the exact source',()=>{
  const block = read('app.js').match(/  const description = \$\('episode-description'\);[\s\S]*?(?=  renderEpisodeRatings\(current\);)/)[0];
  const helper = runInNewContext(common+'\nepisodeDescriptionText');
  const element = (tag,className,content) => ({tag,className,children:[],textContent:content,append(...children){this.children.push(...children);}});
  const description = element('p');
  Object.defineProperty(description,'textContent',{get(){return this.text;},set(value){this.text=value;this.children=[];}});
  const sandbox={episodeDescriptionText:helper,make:element,$:()=>description};
  const tvmaze = data(shows.find(show=>show.id==='resurrection')).find(item=>item.descriptionSource?.kind==='official_teaser');
  const wiki = data(shows.find(show=>show.id==='twin-peaks')).find(item=>item.season===3);
  for (const [current,label] of [[tvmaze,'TVmaze ↗'],[wiki,'Википедия ↗']]) {
    runInNewContext(block,{...sandbox,current});
    assert.equal(description.hidden,false);
    assert.equal(description.textContent,helper(current));
    assert.equal(description.children.length,2);
    const anchor = description.children[1].children[0];
    assert.equal(anchor.tag,'a');
    assert.equal(anchor.textContent,label);
    assert.equal(anchor.href,current.descriptionSource.url);
    assert.equal(anchor.rel,'noopener noreferrer');
    assert.equal(anchor.target,'_blank');
    assert.ok(anchor.title.includes('CC BY-SA 4.0'));
  }
  runInNewContext(block,{...sandbox,current:{description:'Существующее описание'}});
  assert.equal(description.textContent,'Существующее описание');
  assert.equal(description.children.length,0);
  runInNewContext(block,{...sandbox,current:{description:''}});
  assert.equal(description.hidden,true);
  assert.equal(description.children.length,0);
});
