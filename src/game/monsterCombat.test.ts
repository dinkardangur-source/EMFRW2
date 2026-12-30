import test from 'node:test';
import assert from 'node:assert/strict';
import { canResolveMonsterStrike, MONSTER_ATTACK_CYCLE, MONSTER_WINDUP, monsterWindupProgress } from './monsterCombat';
test('monster strikes need a living target still within reach',()=>{
  assert.equal(canResolveMonsterStrike(1.1,1.15,true),true);
  assert.equal(canResolveMonsterStrike(1.3,1.15,true),true);
  assert.equal(canResolveMonsterStrike(1.5,1.15,true),false);
  assert.equal(canResolveMonsterStrike(.1,1.15,false),false);
});
test('heavy beasts telegraph strikes longer but preserve the original attack cycle',()=>{
  assert.ok(MONSTER_WINDUP.golem>MONSTER_WINDUP.goblin);
  for(const duration of Object.values(MONSTER_WINDUP))assert.ok(duration>0&&duration<MONSTER_ATTACK_CYCLE);
  assert.equal(monsterWindupProgress('golem',MONSTER_WINDUP.golem),0);
  assert.equal(monsterWindupProgress('golem',0),1);
});
