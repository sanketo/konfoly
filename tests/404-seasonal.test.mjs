import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const read = file => readFileSync(new URL('../'+file,import.meta.url),'utf8');
const page = read('404.html');
const snow = read('snow.js');
const inline = page.match(/<script>([\s\S]*?)<\/script>/)[1];

function fixture(appearance,design) {
  const values = {'konfoly-appearance-v1':appearance,'konfoly-design-v1':design};
  const events = {};
  const style = () => ({getPropertyValue:()=>'',setProperty(){}});
  const field = {hidden:true,children:[],replaceChildren(...children){this.children=children}};
  const document = {
    documentElement:{dataset:{},style:style()},
    getElementById:id=>id==='snow-field'?field:null,
    createElement:()=>({style:style()})
  };
  class WinterDate extends Date {
    constructor(...args){super(...(args.length?args:[2026,11,29,12,0,0]))}
  }
  const context = {
    document,Date:WinterDate,
    localStorage:{getItem:key=>JSON.stringify(values[key]) ?? null},
    matchMedia:()=>({matches:false,addEventListener(){}}),
    window:{addEventListener:(name,fn)=>events[name]=fn},
    clearTimeout(){},setTimeout:()=>1
  };
  const errorPage = () => {
    runInNewContext(inline+'\n'+snow,context);
    events.pageshow();
  };
  const regularPage = () => runInNewContext(snow+'\napplyDesign(readDesign('+(appearance.newYear===true)+'));',context);
  const state = () => ({
    season:document.documentElement.dataset.season,
    effects:document.documentElement.dataset.effects,
    snow:document.documentElement.dataset.newYear,
    hidden:field.hidden,flakes:field.children.length
  });
  return {values,events,document,errorPage,regularPage,state};
}

test('404 shares the catalogue seasonal settings and ignores obsolete New Year flag when overridden',()=>{
  for (const [appearance,design] of [
    [{},null],
    [{theme:'light',newYear:false},{seasonal:'holiday',effects:true}],
    [{newYear:true},{seasonal:'off',effects:false}],
    [{newYear:true},{seasonal:'summer',effects:true}],
    [{newYear:false},{seasonal:'spring',effects:true}],
    [{newYear:false},{seasonal:'autumn',effects:true}],
    [{newYear:true},null]
  ]) {
    const regular = fixture(appearance,design), error = fixture(appearance,design);
    regular.regularPage();
    error.errorPage();
    assert.deepEqual(error.state(),regular.state());
    assert.equal(error.state().flakes,error.state().hidden?0:44);
  }
  assert.match(page,/<script defer src="\/snow\.js\?v=2"><\/script>/);
  assert.match(page,/snowflake:nth-child\(n\+19\)/);
  assert.match(page,/:is\(\[data-season=spring\],\[data-season=autumn\]\) \.snowflake/);
});

test('returning to 404 re-reads current appearance and seasonal effects',()=>{
  const f = fixture({theme:'dark',newYear:false},{seasonal:'winter',effects:true});
  f.errorPage();
  assert.equal(f.state().flakes,44);
  assert.equal(f.document.documentElement.dataset.theme,'dark');
  f.values['konfoly-appearance-v1']={theme:'light',newYear:true};
  f.values['konfoly-design-v1']={seasonal:'off',effects:false};
  f.events.pageshow();
  assert.equal(f.document.documentElement.dataset.theme,'light');
  assert.equal(f.state().flakes,0);
  assert.equal(f.state().hidden,true);
  f.values['konfoly-design-v1']={seasonal:'autumn',effects:true};
  f.events.pageshow();
  assert.equal(f.state().season,'autumn');
  assert.equal(f.state().flakes,44);
});
