import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const code = ['providers.js','playback.js']
  .map(file => readFileSync(new URL('../' + file, import.meta.url), 'utf8')).join('\n');
function fixture(getPlaylist, getVideo, episode={season:1, episode:1}) {
  const calls = [];
  const nodes = new Map();
  function make(tag, _, text) {
    return {
      tag,textContent:text,children:[],
      append(...items){this.children.push(...items)},
      replaceChildren(...items){this.children=items},
      get firstElementChild(){return this.children[0]},
      addEventListener(){}, removeEventListener(){}, pause(){}, removeAttribute(){}, load(){},
      play(){return Promise.resolve()}
    };
  }
  const $ = id => {
    if (!nodes.has(id)) nodes.set(id,make('div'));
    return nodes.get(id);
  };
  let fail;
  const {createPlayback,resolveNative} = runInNewContext(code + '\n({createPlayback,resolveNative})',{
    URL,AbortController,setTimeout,clearTimeout,document:{},$,make,playbackTime:String,
    fetch: async url => {
      const path = new URL(url).pathname;
      calls.push(path);
      return {ok:true,json:async () => path.endsWith('playlist') ? getPlaylist() : getVideo()};
    },
    createCinemaPlayer:()=>({destroy(){}}),
    bindPlaybackMemory:()=>()=>{},
    bindVideoKeys:()=>()=>{},
    watchPlaybackHealth:(_, fn) => { fail=fn; return ()=>{}; }
  });
  const preferences = {voice:'TVShows',quality:'fullhd',selected:'native'};
  const player = createPlayback({getEpisode:()=>episode,preferences,persist(){},openSources(){}});
  return {$,calls,player,resolveNative,preferences,fail:(...args)=>fail(...args)};
}

test('native stream failing before metadata is resolved again once', async () => {
  let stream = 0;
  const f = fixture(() => ({items:[
    {season:1,episode:1,voiceStudio:'TVShows',vkId:'1'}
  ]}), () => ({sources:{mpegHighUrl:'https://test.okcdn.ru/' + ++stream + '.mp4'}}));
  await f.player.launch('native');
  f.fail('error',4);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(f.$('screen').firstElementChild.src,'https://test.okcdn.ru/2.mp4');
  f.fail('error',4);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(stream,2);
  assert.ok(f.$('screen').firstElementChild.children.some(x => x.textContent === 'Повторить'));
});

test('accepts the provider’s observed VK CDN hosts, but not lookalikes', async () => {
  let host = 'ok6-1.vkuser.net';
  const f = fixture(() => ({items:[
    {season:2,episode:1,voiceStudio:'ТВ3',vkId:'1'}
  ]}), () => ({sources:{mpegFullHdUrl:'https://' + host + '/test.mp4'}}));
  const options = {season:2,episode:1,voice:'ТВ3',quality:'fullhd'};
  const result = await f.resolveNative(options);
  assert.equal(result.url,'https://ok6-1.vkuser.net/test.mp4');
  for (const bad of ['ok6-1.vkuser.net.example.org','uploads.vkuser.net','okcdn.ru.example.org']) {
    host = bad;
    await assert.rejects(() => f.resolveNative(options), /Источник/);
  }
});

function grimmProvider(playlist, streams = {}) {
  const requests = [];
  const {resolveNative,providersFor,embedAddress} = runInNewContext(code + '\n({resolveNative,providersFor,embedAddress})',{
    URL,
    fetch:async href => {
      const url = new URL(href);
      requests.push(url);
      const value = url.pathname.endsWith('/playlist') ? playlist : streams[url.pathname.split('/').pop()];
      return {ok:Boolean(value),json:async()=>value};
    }
  });
  const resolve = (overrides = {}) => resolveNative({
    seriesId:'grimm',season:4,episode:11,voice:'auto',quality:'fullhd',...overrides
  });
  return {resolve,requests,providersFor,embedAddress};
}

test('Grimm uses its Kinopoisk ID, exact episode and available voices, without Mentalist embeds or bitrate', async () => {
  const rows = [
    {season:1,episode:11,voiceStudio:'ТВ3',vkId:'wrong'},
    {season:4,episode:1,voiceStudio:'ТВ3',vkId:'wrong'},
    {season:'4',episode:'11',voiceStudio:'ТВ3',vkId:'dub'}
  ];
  const f = grimmProvider({items:rows},{dub:{sources:{mpegFullHdUrl:'https://test.okcdn.ru/grimm.mp4'}}});
  const result = await f.resolve({voice:'ТВ3'});
  assert.equal(result.url,'https://test.okcdn.ru/grimm.mp4');
  assert.equal(result.metadata,'');
  assert.equal(result.combined,false);
  const query = f.requests[0].searchParams;
  assert.equal(query.get('id'),'582314');
  assert.equal(query.get('sn'),'4');
  assert.equal(query.get('ep'),'11');
  assert.equal(query.get('aggr'),'kp');
  assert.ok(f.requests[1].pathname.endsWith('/video/dub'));
  assert.deepEqual(Array.from(f.providersFor('grimm'),p=>p.id),['native','alloha','file','custom']);
  for (const id of ['namy','tomion']) {
    assert.equal(f.embedAddress(id,4,11,'grimm'),null);
    assert.ok(f.embedAddress(id,4,11,'mentalist'));
  }
  await assert.rejects(f.resolve({voice:'Недоступная'}),/нет выбранной озвучки/);
  await assert.rejects(f.resolve({episode:12}),/Серия недоступна/);
});

test('automatic selection can skip a broken voice and unsafe quality, explicit choice stays pinned', async () => {
  const f = grimmProvider({items:[
    {season:4,episode:11,voiceStudio:'A',vkId:'failed'},
    {season:4,episode:11,voiceStudio:'B',vkId:'works'}
  ]},{works:{sources:{
    mpegFullHdUrl:'https://test.okcdn.ru.example.org/not-video',
    mpegHighUrl:'https://ok3-2.vkuser.net/hd.mp4'
  }}});
  const result = await f.resolve();
  assert.equal(result.url,'https://ok3-2.vkuser.net/hd.mp4');
  assert.match(result.label,/^B · /);
  await assert.rejects(f.resolve({voice:'A'}),/Источник недоступен/);
  await assert.rejects(grimmProvider({items:null}).resolve(),/Серия недоступна/);
  await assert.rejects(grimmProvider(null).resolve(),/Источник недоступен/);
});

test('Grimm chooses the best available version while respecting an explicit voice', async () => {
  const f = grimmProvider({items:[
    {season:4,episode:11,voiceStudio:'Studio A',vkId:'hd'},
    {season:4,episode:11,voiceType:'Studio B',vkId:'fullhd'},
    {season:4,episode:11,voiceType:'Неизвестный',vkId:'unlabeled'}
  ]},{
    hd:{sources:{mpegHighUrl:'https://test.okcdn.ru/720.mp4'}},
    fullhd:{sources:{mpegFullHdUrl:'https://test.okcdn.ru/1080.mp4'}},
    unlabeled:{sources:{mpegLowUrl:'https://test.okcdn.ru/low.mp4'}}
  });
  assert.equal((await f.resolve()).label,'Studio B · Full HD');
  assert.equal((await f.resolve({voice:'Studio A'})).url,'https://test.okcdn.ru/720.mp4');
  assert.equal((await f.resolve({voice:'Studio B'})).url,'https://test.okcdn.ru/1080.mp4');
  assert.equal((await f.resolve({quality:'hd'})).label,'Studio A · HD');
  await assert.rejects(f.resolve({voice:'Неизвестный'}),/нет выбранной озвучки/);
});

test('season fallback uses only the requested episode and original voice',async()=>{
  const requests = [];
  const {resolveNative} = runInNewContext(code+'\n({resolveNative})',{URL,fetch:async href=>{
    const url = new URL(href);
    requests.push(url);
    const rows = [
      {season:4,episode:10,vkId:'adjacent',voiceStudio:'A'},
      {season:3,episode:11,vkId:'wrong-season',voiceStudio:'A'},
      {season:4,episode:11,vkId:'other',voiceStudio:'B'},
      {season:4,episode:11,vkId:'exact',voiceStudio:'A'}
    ];
    return {ok:true,json:async()=>url.pathname.endsWith('/playlist')
      ? {items:url.searchParams.has('ep') ? [] : rows}
      : {sources:{mpegHighUrl:'https://ok3-2.vkuser.net/exact.mp4'}}};
  }});
  const result = await resolveNative({seriesId:'grimm',season:4,episode:11,voice:'A',quality:'hd'});
  assert.equal(result.url,'https://ok3-2.vkuser.net/exact.mp4');
  assert.equal(requests.length,3);
  assert.equal(requests[1].searchParams.get('sn'),'4');
  assert.equal(requests[1].searchParams.has('ep'),false);
  assert.ok(requests[2].pathname.endsWith('/video/exact'));
});

test('retry skips an unplayable URL and uses another quality of the same video',async()=>{
  const f = fixture(()=>({items:[{season:1,episode:1,voiceStudio:'TVShows',vkId:'1'}]}),
    ()=>({sources:{mpegFullHdUrl:'https://test.okcdn.ru/fail.mp4',mpegHighUrl:'https://test.okcdn.ru/hd.mp4'}}));
  await f.player.launch('native');
  assert.equal(f.$('screen').firstElementChild.src,'https://test.okcdn.ru/fail.mp4');
  f.fail('error',4);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(f.$('screen').firstElementChild.src,'https://test.okcdn.ru/hd.mp4');
});
