import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const code=readFileSync(new URL('../player-ui.js',import.meta.url),'utf8');

function fixture() {
  const elements=[];
  function element(tag) {
    const listeners=new Map(),attrs=new Map(),queries=new Map(),classes=new Set();
    const el={
      tag,children:[],textContent:'',hidden:false,open:false,style:{setProperty(){}},
      classList:{
        add(c){classes.add(c)},remove(c){classes.delete(c)},contains(c){return classes.has(c)},
        toggle(c,on){if(on)classes.add(c);else classes.delete(c)}
      },
      setAttribute(k,v){attrs.set(k,String(v))},getAttribute(k){return attrs.get(k)},
      addEventListener(type,fn){if(!listeners.has(type))listeners.set(type,[]);listeners.get(type).push(fn)},
      removeEventListener(type,fn){listeners.set(type,(listeners.get(type)||[]).filter(f=>f!==fn))},
      emit(type,target=this){for(const fn of listeners.get(type)||[])fn({target})},
      append(...items){items.forEach(item=>{item.parentElement=this;this.children.push(item)})},
      querySelector(selector){
        if(!queries.has(selector))queries.set(selector,element(selector));
        return queries.get(selector);
      },
      querySelectorAll(){return []},
      closest(selector){return selector==='button'&&tag==='button'?this:null},
      contains(){return false},focus(){},
      get firstElementChild(){return this.children[0]},
      get lastElementChild(){return this.children.at(-1)},
      set innerHTML(html){
        if(tag==='details'&&html.includes('Качество видео')){
          const summary=element('summary');summary.append(element('span'));
          queries.set('summary',summary);
          this.append(summary,element('quality-list'));
        }
      }
    };
    elements.push(el);
    return el;
  }
  const doc=element('document');
  doc.createElement=element;
  const variants=[
    {field:'mpegLowestUrl',title:'Очень низкое',url:'https://test.okcdn.ru/240.webm'},
    {field:'mpegTinyUrl',title:'Самое низкое',url:'https://test.okcdn.ru/144.webm'}
  ];
  const video=element('video');
  video.parentElement=element('parent');
  Object.assign(video,{paused:true,readyState:1,currentSrc:variants[0].url,videoHeight:240,videoWidth:428,
    duration:500,currentTime:12,buffered:{length:0},volume:1,playbackRate:1});
  let accept=true;const selections=[];
  const createCinemaPlayer=runInNewContext(code+'\ncreateCinemaPlayer',{
    document:doc,playbackRates:[1,2],playbackTime:String,setTimeout,clearTimeout,
    bindPointerBoost:()=>({consumeClick(){return false},destroy(){}}),bindVideoAmbient:()=>()=>{}
  });
  const ui=createCinemaPlayer(video,{variants,url:variants[0].url,onQuality(option){selections.push(option.field);return accept}});
  const menu=elements.find(e=>e.tag==='details');
  const list=menu.lastElementChild,buttons=list.children,trigger=menu.querySelector('summary').firstElementChild;
  return {video,ui,menu,list,buttons,trigger,selections,rejectSwitch(){accept=false},acceptSwitch(){accept=true}};
}

test('quality menu labels only the measured source and marks unknown tiers without inventing p values',()=>{
  const f=fixture();
  f.video.emit('loadedmetadata');
  assert.equal(f.buttons[0].textContent,'240p');
  assert.equal(f.buttons[1].textContent,'Самое низкое');
  assert.match(f.buttons[1].title,/неизвестно/);
  assert.equal(f.trigger.textContent,'240p');
  f.video.readyState=0;
  f.list.emit('click',f.buttons[1]);
  assert.equal(f.selections.length,0);
  f.video.readyState=1;
  f.rejectSwitch();
  f.list.emit('click',f.buttons[1]);
  assert.equal(f.trigger.textContent,'240p');
  f.acceptSwitch();
  f.list.emit('click',f.buttons[1]);
  assert.equal(f.trigger.textContent,'Самое низкое');
  // Queued event for old URL must not assign its height to the newly selected tier.
  f.video.emit('loadedmetadata');
  assert.equal(f.buttons[1].textContent,'Самое низкое');
  f.video.currentSrc='https://test.okcdn.ru/144.webm';
  f.video.videoHeight=144;
  f.video.videoWidth=256;
  f.video.emit('loadedmetadata');
  assert.equal(f.trigger.textContent,'144p');
  assert.deepEqual(f.buttons.map(b=>b.textContent),['240p','144p']);
  assert.deepEqual(f.buttons.map(b=>b.getAttribute('aria-pressed')),['false','true']);
  f.ui.rejectQuality('https://test.okcdn.ru/144.webm','https://test.okcdn.ru/240.webm');
  assert.equal(f.buttons[1].hidden,true);
  assert.equal(f.trigger.textContent,'240p');
  assert.equal(f.menu.hidden,true);
  f.ui.destroy();
});
