import assert from 'node:assert/strict';
import test from 'node:test';
import { KINGDOM_LANDMARKS } from './types';
import { KINGDOM_BUILDING_ART } from '../components/kingdomBuildingArtData';

test('every royal court landmark and barracks has a distinct offline-rendered WebP preview', () => {
  const ids = [...KINGDOM_LANDMARKS.map(l=>l.id),'barracks'] as const;
  const unique = new Set<string>();
  let bytes=0;
  for (const id of ids) {
    const uri=KINGDOM_BUILDING_ART[id];
    assert.ok(uri?.startsWith('data:image/webp;base64,'),id);
    const image=Buffer.from(uri.slice('data:image/webp;base64,'.length),'base64');
    assert.equal(image.toString('ascii',0,4),'RIFF',id);
    assert.equal(image.toString('ascii',8,12),'WEBP',id);
    assert.ok(image.length>1000, id);
    unique.add(uri);bytes+=image.length;
  }
  assert.equal(unique.size,ids.length);
  assert.ok(bytes<100_000,`Preview art must stay compact: ${bytes} bytes`);
});
