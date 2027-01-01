import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read = file => readFileSync(new URL('../'+file,import.meta.url),'utf8');
const code = ['library.js','site-pages.js','video-progress.js'].map(read).join('\n');
function fixture() {
  const saved = new Map(), session = new Map();
  const storage = values => ({getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)});
  const localStorage = storage(saved),sessionStorage = storage(session);
  const clock = {now:()=>100000};
  const api = runInNewContext(code+'\n({allShows,resumeRecordFor,latestCatalogueResume,rememberCatalogueResume,consumeCatalogueResume,catalogueResumeIntentKey})',
    {localStorage,sessionStorage,Date:clock});
  const entry = {season:1,episode:2,time:210,duration:2600,updatedAt:70000,source:'native',completed:false,voice:'TVShows'};
  const show = id => api.allShows.find(show=>show.id===id);
  function progress(id, last = entry) { saved.set(id+'-progress-v1',JSON.stringify({last})); }
  function history(id,record) { saved.set(id+'-history-v2',JSON.stringify({[record.season+':'+record.episode]:record})); }
  return {...api,progress,history,show,entry,saved,session,clock};
}

test('no progress, mere series visit, manual watched history, invalid or completed pointer never invent a resume',()=>{
  const f=fixture(), show=f.show('grimm');
  f.saved.set('konfoly-last-series','grimm');
  f.history('grimm',{...f.entry,completed:true});
  assert.equal(f.latestCatalogueResume(f.allShows),null);
  for(const patch of [{season:99},{episode:999},{time:0},{time:-1},{time:2600},{duration:0},{duration:NaN},
    {updatedAt:0},{updatedAt:'90000'},{source:'alloha'},{completed:true},{season:'1'},{episode:'2'}]) {
    f.progress('grimm',{...f.entry,...patch,updatedAt:patch.updatedAt ?? 80000});
    assert.equal(f.resumeRecordFor(show),null,JSON.stringify(patch));
  }
  f.saved.set('grimm-progress-v1','not-json');
  assert.equal(f.resumeRecordFor(show),null);
});

test('latest actual timestamp across visible shows is used; merely opening a newer card is irrelevant',()=>{
  const f=fixture();
  f.progress('grimm',{...f.entry,updatedAt:72000});
  f.progress('white-collar',{...f.entry,season:2,episode:3,updatedAt:83000,time:321});
  f.saved.set('konfoly-last-series','dexter');
  const chosen=f.latestCatalogueResume(f.allShows);
  assert.equal(chosen.show.id,'white-collar');
  assert.equal(chosen.show.path(chosen.record.season,chosen.record.episode),'/white-collar/?season=2&episode=3');
  assert.equal(chosen.record.time,321);
  const previous=f.latestCatalogueResume(f.allShows,id=>id==='white-collar');
  assert.equal(previous.show.path(previous.record.season,previous.record.episode),'/grimm/season/1/?episode=2');
});

test('newer or equal history completion overrides a stale progress pointer; older history cannot overwrite a real rewatch',()=>{
  const f=fixture(), show=f.show('mentalist');
  f.progress(show.id);
  f.history(show.id,{...f.entry,time:515,updatedAt:71000});
  assert.equal(f.resumeRecordFor(show).time,515);
  f.history(show.id,{...f.entry,completed:true});
  assert.equal(f.resumeRecordFor(show),null);
  f.history(show.id,{...f.entry,completed:true,updatedAt:60000});
  assert.equal(f.resumeRecordFor(show).time,210);
  f.saved.set(show.id+'-progress-v1',JSON.stringify({last:{season:1,episode:2},entries:{'1:2':f.entry}}));
  assert.equal(f.resumeRecordFor(show).time,210);
});

test('intent is exact, private to the tab, expiring and consumed once (no URL time or media data)',()=>{
  const f=fixture(), show=f.show('grimm');f.progress(show.id);
  const record=f.resumeRecordFor(show);
  assert.equal(f.consumeCatalogueResume(record),false);
  f.rememberCatalogueResume({...record,url:'private-source',voice:'private-voice'});
  const intent=JSON.parse(f.session.get(f.catalogueResumeIntentKey));
  assert.deepEqual(Object.keys(intent).sort(),['clickedAt','episode','season','seriesId','updatedAt']);
  assert.equal(f.consumeCatalogueResume(record),true);
  assert.equal(f.consumeCatalogueResume(record),false);
  for (const patch of [{seriesId:'dexter'},{episode:3},{updatedAt:71000},null]) {
    f.rememberCatalogueResume(record);
    assert.equal(f.consumeCatalogueResume(patch ? {...record,...patch} : null),false);
    assert.equal(f.session.size,0);
  }
  f.rememberCatalogueResume(record);f.clock.now=()=>130000;
  assert.equal(f.consumeCatalogueResume(record),false);
  f.rememberCatalogueResume(record);f.clock.now=()=>120000;
  assert.equal(f.consumeCatalogueResume(record),false);
});

test('global settings reuse the same global controls without silently selecting a series',()=>{
  const html=read('index.html');
  assert.match(html,/<section id="settings" class="page" hidden>/);
  for(const id of ['theme','accent','seasonal','playerStyle','effects','reset-design','spoilers']) assert.match(html,new RegExp('id="'+id+'"'));
  assert.doesNotMatch(html,/id="settings-sources"|id="sync-status"|id="cardGlow"/);
  assert.match(read('landing.js'),/legacyRedirect = \/\^#\(watch\|catalog\|settings\|tgWebApp\)/);
  assert.match(read('landing.js'),/if \(!event\.isTrusted \|\| event\.button !== 0/);
  assert.match(read('app.js'),/const explicitResume = consumeCatalogueResume\(matchingResume\)/);
  assert.match(read('app.js'),/if \(explicitResume\) \{\s*preferences.selected = matchingResume.source/);
  assert.match(read('app.js'),/if \(explicitResume && page === 'watch' && preferences\.selected !== 'file'\) startPlayback\(\)/);
});
