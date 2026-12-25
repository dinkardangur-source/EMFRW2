import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addOrUpdateBookmark,
  createBookmark,
  filterBookmarks,
  isLocationBookmarked,
  removeBookmark,
  renameBookmark,
} from './bookmarks';

test('createBookmark clamps coordinates and sanitizes labels', () => {
  const bm = createBookmark({
    kind: 'monster',
    label: '   Fire   Dragon   ',
    tx: 2500,
    ty: -5,
  });
  assert.equal(bm.tx, 2047);
  assert.equal(bm.ty, 0);
  assert.equal(bm.label, 'Fire Dragon');
  assert.equal(bm.id, 'bm_monster_2047_0');
});

test('addOrUpdateBookmark deduplicates matching tile and kind', () => {
  const first = createBookmark({ kind: 'resource', label: 'Gold Mine', tx: 500, ty: 600 });
  const updated = createBookmark({ kind: 'resource', label: 'Rich Gold Vein', tx: 500, ty: 600 });
  const other = createBookmark({ kind: 'building', label: 'Watchtower', tx: 500, ty: 600 });

  let list = addOrUpdateBookmark([], first);
  list = addOrUpdateBookmark(list, updated);
  assert.equal(list.length, 1);
  assert.equal(list[0].label, 'Rich Gold Vein');

  list = addOrUpdateBookmark(list, other);
  assert.equal(list.length, 2);
  assert.equal(isLocationBookmarked(list, 'resource', 500, 600), true);
  assert.equal(isLocationBookmarked(list, 'monster', 500, 600), false);
});

test('filterBookmarks, renameBookmark, and removeBookmark work deterministically', () => {
  const b1 = createBookmark({ kind: 'monster', label: 'Goblin Camp', tx: 100, ty: 200 });
  const b2 = createBookmark({ kind: 'shrine', label: 'Imperial Congress', tx: 1024, ty: 1024 });
  let list = addOrUpdateBookmark(addOrUpdateBookmark([], b1), b2);

  assert.equal(filterBookmarks(list, 'all').length, 2);
  assert.equal(filterBookmarks(list, 'monster').length, 1);
  assert.equal(filterBookmarks(list, 'shrine')[0].label, 'Imperial Congress');

  list = renameBookmark(list, b1.id, 'Elite Goblin');
  assert.equal(list.find((b) => b.id === b1.id)?.label, 'Elite Goblin');

  list = removeBookmark(list, b2.id);
  assert.equal(list.length, 1);
  assert.equal(filterBookmarks(list, 'shrine').length, 0);
});
