import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const css = readFileSync(new URL('../player.css',import.meta.url),'utf8');
const rule = selector => {
  const line = css.indexOf('\n'+selector+'{');
  assert.notEqual(line,-1,selector);
  const start = line+1;
  return css.slice(start+selector.length+1,css.indexOf('}',start));
};

test('cinema control buttons have no decorative outline and selected controls retain their tonal fill',()=>{
  const controls = '.cinema-player :is(.cinema-controls,.cinema-quality)';
  const ordinary = rule(controls+' :where(button,.cinema-menu summary)');
  assert.match(ordinary,/border:1px solid transparent;/);
  assert.match(ordinary,/width:44px;height:44px;min-height:44px/);
  assert.match(ordinary,/background:var\(--control-glass\)/);
  const selected = rule(controls+' :is(.cinema-toggle,[aria-pressed=true])');
  assert.match(selected,/background:color-mix\(in srgb,var\(--tint\) 38%,#101114\)/);
  assert.doesNotMatch(selected,/border/);
  assert.match(rule('.cinema-player .cinema-center'),/border:0;/);
});

test('cinema keyboard focus and the popup panel outline are separate from decorative control edges',()=>{
  assert.match(rule('.cinema-player :is(button,summary,input):focus-visible'),/outline:2px solid var\(--control-focus\);outline-offset:2px/);
  assert.match(rule('.cinema-speed-options'),/border:1px solid var\(--control-edge\);/);
  assert.match(rule('.cinema-player .cinema-speed-options button'),/border-color:transparent;/);
});
