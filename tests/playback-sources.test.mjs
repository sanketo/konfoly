import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const code = ['providers.js','playback.js']
  .map(file => readFileSync(new URL('../' + file, import.meta.url), 'utf8')).join('\n');
function fixture(getPlaylist, getVideo, episode={season:1, episode:1}) {
  const calls = [], goals = [], persisted = [];
  const nodes = new Map();
  function make(tag, _, text) {
    const events = new Map();
    return {
      tag,textContent:text,children:[],
      append(...items){this.children.push(...items)},
      replaceChildren(...items){this.children=items},
      get firstElementChild(){return this.children[0]},
      querySelector(tag){return this.children.find(x => x.tag === tag)},
      addEventListener(type,fn){events.set(type,fn)},
      removeEventListener(type,fn){if (events.get(type) === fn) events.delete(type)},
      emit(type){events.get(type)?.()}, pause(){}, removeAttribute(){}, load(){},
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
    location:{origin:'https://konfoly.duckdns.org'},
    isMobileCinema:()=>false,
    fetch: async url => {
      const path = new URL(url).pathname;
      calls.push(path);
      return {ok:true,json:async () => path.endsWith('playlist') ? getPlaylist() : getVideo()};
    },
    createCinemaPlayer:(video,options)=>{
      video.choose = options.onQuality;
      video.variants = options.variants;
      return {destroy(){},rejectQuality(url){video.failedQuality=url}};
    },
    bindPlaybackMemory:(video,context,status,memory)=>{video.memory=memory;return ()=>{}},
    bindVideoKeys:()=>()=>{},
    watchPlaybackHealth:(_, fn) => { fail=fn; return ()=>{}; }
  });
  const preferences = {voice:'TVShows',quality:'fullhd',selected:'native'};
  const player = createPlayback({getEpisode:()=>episode,preferences,persist(){persisted.push({...preferences})},openSources(){},
    onGoal: goal => goals.push(goal)});
  return {$,calls,goals,persisted,player,resolveNative,preferences,fail:(...args)=>fail(...args)};
}

test('native stream failing before metadata is resolved again once', async () => {
  let stream = 0;
  const f = fixture(() => ({items:[
    {season:1,episode:1,voiceStudio:'TVShows',vkId:'1'}
  ]}), () => ({sources:{mpegHighUrl:'https://test.okcdn.ru/' + ++stream + '.mp4'}}));
  await f.player.launch('native');
  f.fail('error',4);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(f.goals,['play_intent']);
  assert.equal(f.$('screen').firstElementChild.src,'https://test.okcdn.ru/2.mp4');
  f.fail('error',4);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(stream,2);
  assert.ok(f.$('screen').firstElementChild.children.some(x => x.textContent === 'Повторить'));
  assert.deepEqual(f.goals,['play_intent','playback_error']);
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
  assert.equal((await f.resolve()).label,'Studio B · 1080p');
  assert.equal((await f.resolve({voice:'Studio A'})).url,'https://test.okcdn.ru/720.mp4');
  assert.equal((await f.resolve({voice:'Studio B'})).url,'https://test.okcdn.ru/1080.mp4');
  assert.equal((await f.resolve({quality:'hd'})).label,'Studio A · 720p');
  await assert.rejects(f.resolve({voice:'Неизвестный'}),/нет выбранной озвучки/);
});

const testPlaylist = () => ({items:[{season:1,episode:1,voiceStudio:'TVShows',vkId:'1'}]});
const testVideo = () => ({sources:{mpegHighUrl:'https://test.okcdn.ru/test.mp4'}});

test('one HTML5 playback start per deliberate attempt, including rebuffering and relaunch', async () => {
  const f = fixture(testPlaylist,testVideo);
  await f.player.launch('native');
  const first = f.$('screen').firstElementChild;
  first.emit('loadedmetadata');
  assert.deepEqual(f.goals,['play_intent']);
  first.emit('playing');
  first.emit('pause');
  first.emit('timeupdate');
  first.emit('playing');
  assert.deepEqual(f.goals,['play_intent','playback_start']);
  f.fail('error',4);
  await new Promise(resolve => setImmediate(resolve));
  f.$('screen').firstElementChild.emit('playing');
  await f.player.relaunch('native',0);
  first.emit('playing');
  f.$('screen').firstElementChild.emit('playing');
  assert.deepEqual(f.goals,['play_intent','playback_start']);
  f.player.clearMedia();
  await f.player.launch('native');
  f.$('screen').firstElementChild.emit('playing');
  assert.deepEqual(f.goals,['play_intent','playback_start','play_intent','playback_start']);
});

test('iframe load never confirms playback', async () => {
  const f = fixture(testPlaylist,testVideo);
  await f.player.launch('namy');
  const frame = f.$('screen').firstElementChild;
  assert.equal(frame.tag,'iframe');
  frame.emit('load');
  assert.deepEqual(f.goals,['play_intent']);
});

test('failed native resolution reports error; superseded requests do not', async () => {
  const failure = fixture(() => null,testVideo);
  await failure.player.launch('native');
  assert.deepEqual(failure.goals,['play_intent','playback_error']);
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  const cancelled = fixture(() => pending,testVideo);
  const started = cancelled.player.launch('native');
  cancelled.player.clearMedia();
  release(testPlaylist());
  await started;
  assert.deepEqual(cancelled.goals,['play_intent']);
});

test('the idle player button and explicit retry each count one real attempt', async () => {
  const f = fixture(() => null,testVideo);
  f.player.showIdle();
  assert.deepEqual(f.goals,[]);
  f.$('screen').firstElementChild.children.find(x => x.tag === 'button').onclick();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(f.goals,['play_intent','playback_error']);
  f.$('screen').firstElementChild.children.find(x => x.textContent === 'Повторить').onclick();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(f.goals,['play_intent','playback_error','play_intent','playback_error']);
});

test('an aborted HTML5 media load is not counted as a playback error', async () => {
  const f = fixture(testPlaylist,testVideo);
  await f.player.launch('native');
  f.fail('error',1);
  assert.deepEqual(f.goals,['play_intent']);
});
test('quality menu keeps only distinct safe streams from the selected voice', async () => {
  const f = grimmProvider({items:[{season:4,episode:11,voiceStudio:'A',vkId:'one'}]},{
    one:{sources:{mpegFullHdUrl:'https://test.okcdn.ru/full',mpegHighUrl:'https://test.okcdn.ru/hd',
      mpegLowUrl:'https://test.okcdn.ru/hd',mpegMediumUrl:'https://test.okcdn.ru.invalid/x'}}
  });
  const result = await f.resolve();
  assert.deepEqual(Array.from(result.variants,v=>v.field),['mpegFullHdUrl','mpegHighUrl']);
});

test('quality changes keep the media element and restore the old stream after failure', async () => {
  const high = 'https://test.okcdn.ru/1080.mp4';
  const low = 'https://test.okcdn.ru/720.mp4';
  const f = fixture(() => ({items:[{season:1,episode:1,voiceStudio:'TVShows',vkId:'A'}]}),
    () => ({sources:{mpegFullHdUrl:high,mpegHighUrl:low}}));
  await f.player.launch('native');
  const video = f.$('screen').querySelector('video');
  Object.assign(video,{paused:true,currentTime:91.25,playbackRate:1.75,volume:0.4,muted:true,
    play(){assert.fail('paused playback must stay paused')}});
  video.emit('loadedmetadata');
  assert.equal(video.choose({url:low,title:'720p',field:'mpegHighUrl'}),true);
  assert.equal(video.src,low);
  assert.equal(f.preferences.quality,'fullhd');
  assert.equal(video.memory.resumeTime,91.25);
  assert.equal(video.defaultPlaybackRate,1.75);
  f.fail('error',4);
  assert.equal(video.src,high);
  assert.equal(video.failedQuality,low);
  assert.equal(f.preferences.quality,'fullhd');
  assert.equal(video.volume,0.4);
  assert.equal(video.muted,true);
  assert.equal(f.$('screen').querySelector('video'),video);
});

function loadMetadata(video,{src=video.src,height=1080,width=Math.round(height*16/9)}={}) {
  Object.assign(video,{currentSrc:src,readyState:1,videoHeight:height,videoWidth:width});
  video.emit('loadedmetadata');
}

test('confirmed quality field survives next episode and temporary fallback without storing stream URLs', async () => {
  const episode = {season:1,episode:1};
  const mediaUrl = part => 'https://test.okcdn.ru/' + episode.episode + '-' + part + '.mp4';
  const f = fixture(() => ({items:[{...episode,voiceStudio:'TVShows',vkId:String(episode.episode)}]}),
    () => ({sources:{mpegFullHdUrl:mediaUrl('full'),mpegLowestUrl:mediaUrl('small'),
      ...(episode.episode !== 3 ? {mpegTinyUrl:mediaUrl('tiny')} : {})}}),episode);
  await f.player.launch('native');
  let video = f.$('screen').querySelector('video');
  loadMetadata(video);
  video.emit('playing');
  const calls = f.calls.length;
  const before = f.persisted.length;
  const old = video.src;
  const tiny = video.variants.find(v=>v.field==='mpegTinyUrl');
  assert.equal(video.choose(tiny),true);
  assert.equal(f.preferences.quality,'fullhd');
  assert.equal(f.persisted.length,before);
  // A queued notification for the prior stream cannot confirm the new choice.
  loadMetadata(video,{src:old,height:1080});
  assert.equal(f.preferences.quality,'fullhd');
  // Nor can a second selection supersede a quality switch before metadata.
  assert.equal(video.choose(video.variants.find(v=>v.field==='mpegLowestUrl')),false);
  loadMetadata(video,{src:tiny.url,height:144,width:256});
  assert.equal(f.preferences.quality,'mpegTinyUrl');
  assert.equal(f.persisted.at(-1).quality,'mpegTinyUrl');
  assert.equal(f.persisted.length,before+1);
  assert.ok(!JSON.stringify(f.persisted).includes(tiny.url));
  assert.equal(f.$('quality-status').textContent,'256 × 144');
  assert.match(f.$('source-status').textContent,/144p/);
  assert.equal(f.calls.length,calls);
  video.emit('playing');
  assert.deepEqual(f.goals,['play_intent','playback_start']);
  for (const [number,expected,height] of [[2,'tiny',144],[3,'small',240],[4,'tiny',144]]) {
    episode.episode=number;
    await f.player.launch('native');
    video=f.$('screen').querySelector('video');
    assert.equal(video.src,mediaUrl(expected));
    loadMetadata(video,{height});
    assert.equal(f.preferences.quality,'mpegTinyUrl');
    if(number===3)assert.match(f.$('source-status').textContent,/выбранное качество недоступно/);
  }
});

test('bad, failed, cancelled or superseded quality changes never persist the preference', async () => {
  for (const outcome of ['failed','abort','switchEpisode']) {
    const f=fixture(testPlaylist,()=>({sources:{
      mpegFullHdUrl:'https://test.okcdn.ru/full',mpegLowUrl:'https://test.okcdn.ru/low'
    }}));
    await f.player.launch('native');
    const video=f.$('screen').querySelector('video');
    loadMetadata(video);
    const option=video.variants.find(v=>v.field==='mpegLowUrl');
    assert.equal(video.choose({...option,field:'https://not-a-quality.example'}),false);
    assert.equal(video.choose({...option,url:'https://not-a-stream.example'}),false);
    assert.equal(video.choose(option),true);
    // Metadata without video dimensions is not a confirmed video preference.
    if(outcome==='switchEpisode')loadMetadata(video,{height:0,width:0});
    assert.equal(f.preferences.quality,'fullhd');
    if(outcome==='failed') {
      f.fail('error',4);
      loadMetadata(video,{height:1080});
      assert.ok(video.failedQuality);
    } else if(outcome==='abort') f.fail('error',1);
    else f.player.clearMedia();
    loadMetadata(video,{src:option.url,height:240});
    assert.equal(f.preferences.quality,'fullhd');
    assert.ok(f.persisted.every(p=>p.quality==='fullhd'));
    assert.deepEqual(f.goals,['play_intent']);
  }
});

test('legacy defaults and explicit quality ranking are distinct; a missing tier prefers a lower tier', async () => {
  const f=grimmProvider({items:[{season:4,episode:11,voiceStudio:'A',vkId:'one'}]},{
    one:{sources:{mpeg4kUrl:'https://test.okcdn.ru/4k',mpegFullHdUrl:'https://test.okcdn.ru/full',
      mpegHighUrl:'https://test.okcdn.ru/hd',mpegTinyUrl:'https://test.okcdn.ru/tiny'}}
  });
  assert.equal((await f.resolve()).url,'https://test.okcdn.ru/4k');
  assert.equal((await f.resolve({quality:'hd'})).url,'https://test.okcdn.ru/hd');
  assert.equal((await f.resolve({quality:'mpegFullHdUrl'})).url,'https://test.okcdn.ru/full');
  const fallback=await f.resolve({quality:'mpegLowUrl'});
  assert.equal(fallback.url,'https://test.okcdn.ru/tiny');
  assert.equal(fallback.qualityNotice,'выбранное качество недоступно');
  assert.equal((await f.resolve({quality:'mpegTinyUrl'})).qualityNotice,'');
  assert.deepEqual(Array.from(fallback.variants,v=>v.title),['2160p','1080p','720p','144p']);
});

test('CVH nominal numeric classes use only the source metadata response, including all six common tiers', async () => {
  const sources=Object.fromEntries(['mpegFullHdUrl','mpegHighUrl','mpegMediumUrl','mpegLowUrl','mpegLowestUrl','mpegTinyUrl']
    .map(field=>[field,'https://test.okcdn.ru/'+field]));
  const f=grimmProvider({items:[{season:4,episode:11,voiceStudio:'A',vkId:'one'}]},{one:{sources}});
  const result=await f.resolve();
  assert.deepEqual(Array.from(result.variants,v=>v.title),['1080p','720p','480p','360p','240p','144p']);
  assert.equal(f.requests.length,2); // playlist + video metadata, no requests to variants
});
