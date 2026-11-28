import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { GALLERY_LIBRARIES, isGalleryNodeType } from './gallery-libraries.js';

test('all six galleries bundle searchable entries and resolvable image URLs', () => {
  assert.equal(Object.keys(GALLERY_LIBRARIES).length, 6);
  for (const [type, library] of Object.entries(GALLERY_LIBRARIES)) {
    assert.ok(isGalleryNodeType(type));
    assert.ok(library.COUNT > 0);
    assert.equal(library.ITEMS.length, library.COUNT);
    assert.equal(library.CATEGORIES.reduce((sum, item) => sum + item.count, 0), library.COUNT);
    const ids = new Set();
    for (const [id, category, search] of library.ITEMS) {
      assert.ok(id && category && search);
      assert.ok(!ids.has(id), `${type}: duplicate ${id}`);
      ids.add(id);
      assert.equal(new URL(library.thumbUrl(id)).protocol, 'https:');
      assert.equal(new URL(library.rawUrl(id)).protocol, 'https:');
    }
    assert.equal(library.rawUrl('missing-id'), '');
  }
  assert.equal(isGalleryNodeType('toString'), false);
  assert.equal(isGalleryNodeType('textToImage'), false);
});

test('gallery node imports the bundled registry instead of ignored runtime data', () => {
  const source = fs.readFileSync(new URL('../components/nodes/GalleryLibraryNode.jsx', import.meta.url), 'utf8');
  assert.match(source, /from '\.\.\/\.\.\/utils\/gallery-libraries'/);
  assert.doesNotMatch(source, /from ['"].*data\/gallery/);
});
