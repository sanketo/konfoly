import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync as readFile} from 'node:fs';
import {runInNewContext} from 'node:vm';
const read = file => readFile(new URL('../'+file,import.meta.url),'utf8');
const app = read('app.js');
const disclosure = app.slice(app.indexOf('const episodeRecaps ='),app.indexOf('function renderWatch()'));
const importance = app.slice(app.indexOf('let importanceRevealed ='),app.indexOf("$('importance-override').onchange"));
function element(tag='div',className,textContent='') {
  return {tag,className,textContent,children:[],dataset:{},hidden:false,open:false,attributes:{},events:{},
    append(...children){this.children.push(...children)},replaceChildren(...children){this.children=children},
    setAttribute(name,value){this.attributes[name]=value},addEventListener(name,fn){this.events[name]=fn},
    fire(name){this.events[name]?.()}};
}
function fixture({spoilers=false,seriesId='mentalist',hiddenTitle='6:8'}={}) {
  const nodes = {}; const $ = id => nodes[id] ??= element();
  const key = item => `${item.season}:${item.episode}`;
  let current = {season:1,episode:1};
  const series = {id:seriesId,hiddenTitle};
  const preferences = {spoilers,importance:{}};
  const classification = item => item.info || {importance:'unconfirmed',confidence:'unknown'};
  const catalog = {visibleTitle:(item,enabled)=>!enabled && hiddenTitle===key(item)?'':item.ru||item.title};
  const sandbox = { $,key,series,preferences,classification,catalog,make:element,current,
    setSelectValue(){},openSheet(){},importanceLabels:{key:'Ключевая',regular:'Обычная',unconfirmed:'Не подтверждена'}};
  const runtime = runInNewContext('let editEpisode;\n'+disclosure+'\n'+importance+'\n({renderEpisodePlot,renderEpisodeTitle,clearEpisodeDisclosure,showImportance})',sandbox);
  return { $,runtime,preferences,setCurrent:item=>{sandbox.current=item} };
}
const story = {season:1,episode:2,title:'Example',info:{importance:'key',confidence:'high',importanceReason:'PRIVATE SPOILER',source:'https://www.tvmaze.com/episodes/42'}};
const visibleChildren = node => node.children.map(x=>typeof x==='string'?x:x.textContent||visibleChildren(x).join(' ')).join(' ');

test('closed story-only disclosure contains no plot text; native open/close reveal and remove actual existing note',()=>{
  const {$,runtime} = fixture(); const plot=$('episode-plot');const content=$('plot-content');
  runtime.renderEpisodePlot(story);
  assert.equal(plot.hidden,false);
  assert.equal(plot.open,false);
  assert.equal($('plot-heading').textContent,'Сюжетная значимость');
  assert.equal(content.children.length,0);
  plot.open=true;plot.fire('toggle');assert.match(visibleChildren(content),/PRIVATE SPOILER/);
  assert.equal(content.children[1].href,story.info.source);
  assert.equal($('plot-warning').textContent,'Спойлеры · скрыть');
  plot.open=false;plot.fire('toggle');assert.equal(content.children.length,0);
});

test('switch episodes resets manual reveal; hide truly empty section; full recap retains separate section and source',()=>{
  const {$,runtime,preferences} = fixture(); const plot=$('episode-plot');const content=$('plot-content');
  runtime.renderEpisodePlot(story);plot.open=true;plot.fire('toggle');
  runtime.renderEpisodePlot({...story,episode:3});assert.equal(plot.open,false);assert.equal(content.children.length,0);
  runtime.renderEpisodePlot({season:1,episode:4,title:'Ordinary'});assert.equal(plot.hidden,true);assert.equal(content.children.length,0);
  const recap={season:4,episode:11,info:story.info};
  preferences.spoilers=true;
  runtime.renderEpisodePlot(recap);
  assert.equal(plot.hidden,false);assert.equal(plot.open,true);assert.equal($('plot-heading').textContent,'Сюжет и развязка');
  assert.match(visibleChildren(content),/Пересказ/);
  assert.ok(content.children.some(n=>n.href==='https://en.wikipedia.org/wiki/The_Mentalist_season_4#Episodes'));
  runtime.clearEpisodeDisclosure();assert.equal(plot.hidden,true);assert.equal(plot.open,false);assert.equal(content.children.length,0);
  preferences.spoilers=false;runtime.renderEpisodePlot(recap);assert.equal(plot.open,false);assert.equal(content.children.length,0);
});

test('known spoiler title is revealed only for the chosen episode and cleared off-page',()=>{
  const {$,runtime,setCurrent,preferences} = fixture();
  const secret={season:6,episode:8,title:'Original secret title',ru:'Русский спойлер'};
  const ordinary={season:6,episode:9,title:'Ordinary'};
  setCurrent(secret);runtime.renderEpisodeTitle(secret);
  assert.equal($('episode-title').textContent,'Серия 8');
  assert.equal($('episode-title-original').textContent,'');
  assert.equal($('reveal-episode-title').hidden,false);
  $('reveal-episode-title').onclick();assert.equal($('episode-title').textContent,secret.ru);assert.equal($('episode-title-original').textContent,secret.title);
  assert.equal($('reveal-episode-title').attributes['aria-expanded'],'true');
  setCurrent(ordinary);runtime.renderEpisodeTitle(ordinary);assert.equal($('reveal-episode-title').hidden,true);
  setCurrent(secret);runtime.renderEpisodeTitle(secret);assert.equal($('episode-title').textContent,'Серия 8');
  $('reveal-episode-title').onclick();runtime.clearEpisodeDisclosure();
  assert.equal($('episode-title').textContent,'');assert.equal($('episode-title-original').textContent,'');
  runtime.renderEpisodeTitle(secret);assert.equal($('episode-title').textContent,'Серия 8');
  preferences.spoilers=true;runtime.renderEpisodeTitle(secret);assert.equal($('episode-title').textContent,secret.ru);assert.equal($('reveal-episode-title').hidden,true);
});

test('catalogue importance dialog supports hiding, opening another episode and closing without old spoiler DOM',()=>{
  const {$,runtime} = fixture();
  runtime.showImportance(story);assert.doesNotMatch(visibleChildren($('importance-details')),/PRIVATE SPOILER/);
  $('reveal-details').onclick();assert.match(visibleChildren($('importance-details')),/PRIVATE SPOILER/);
  assert.equal($('reveal-details').attributes['aria-expanded'],'true');
  $('reveal-details').onclick();assert.doesNotMatch(visibleChildren($('importance-details')),/PRIVATE SPOILER/);
  $('reveal-details').onclick();$('details-dialog').fire('close');assert.equal($('importance-details').children.length,0);
  runtime.showImportance({season:1,episode:3,info:{importance:'regular',confidence:'medium'}});
  assert.equal($('reveal-details').hidden,true);
});
