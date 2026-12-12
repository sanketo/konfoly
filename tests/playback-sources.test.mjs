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
