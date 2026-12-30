import assert from 'node:assert/strict';
import test from 'node:test';
import { QUEST_DEFS, QuestId } from './types.ts';

test('includes all five Nepalese festival event quests with valid goals and rewards', () => {
  const expected: Array<{ id: QuestId; tag: string }> = [
    { id: 'dashain_durga', tag: 'Dashain' },
    { id: 'tihar_lights', tag: 'Tihar' },
    { id: 'holi_battle', tag: 'Fagu Purnima' },
    { id: 'maghe_harvest', tag: 'Maghe Sankranti' },
    { id: 'bisket_towers', tag: 'Bisket Jatra' },
  ];

  const byId = new Map(QUEST_DEFS.map((q) => [q.id, q]));
  assert.equal(byId.size, QUEST_DEFS.length, 'quest IDs must be unique');

  for (const item of expected) {
    const q = byId.get(item.id);
    assert.ok(q, `missing festival quest ${item.id}`);
    assert.equal(q.category, 'festival');
    assert.equal(q.festivalTag, item.tag);
    assert.ok(q.goal > 0, `goal must be positive for ${item.id}`);
    assert.ok(Object.keys(q.reward).length > 0, `reward must be non-empty for ${item.id}`);
    for (const val of Object.values(q.reward)) {
      assert.ok((val ?? 0) > 0, `reward amount must be positive for ${item.id}`);
    }
  }
});

test('keeps existing kingdom quests categorized separately from festival events', () => {
  const kingdom = QUEST_DEFS.filter((q) => q.category === 'kingdom');
  const festival = QUEST_DEFS.filter((q) => q.category === 'festival');
  assert.equal(kingdom.length, 8);
  assert.equal(festival.length, 5);
});
