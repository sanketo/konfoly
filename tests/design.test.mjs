import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
test('season boundaries follow the local calendar including New Year',()=>{
  const season = runInNewContext(readFileSync(new URL('../snow.js',import.meta.url),'utf8')+';seasonalTheme',
    {document:{documentElement:{style:{getPropertyValue:()=>''}}}});
  for(const [month,day,name] of [[12,19,'winter'],[12,20,'holiday'],[1,8,'holiday'],[1,9,'winter'],[3,1,'spring'],[6,1,'summer'],[9,1,'autumn']]){
    assert.equal(season(new Date(2026,month-1,day)),name);
  }
});
