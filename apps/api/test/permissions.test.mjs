import {test} from 'node:test';
import assert from 'node:assert/strict';
import {permits} from '../src/common/permissions.ts';
for(const [role,expected] of [['OWNER',[true,true,true]],['EDITOR',[true,true,false]],['READER',[true,false,false]]]){
  test(`${role} capability matrix`,()=>assert.deepEqual(['read','write','manage'].map(cap=>permits(role,cap)),expected));
}
test('unknown roles and capabilities fail closed',()=>{assert.equal(permits('UNKNOWN','read'),false);assert.equal(permits('OWNER','unknown'),false);});
