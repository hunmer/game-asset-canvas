import test from 'node:test';
import assert from 'node:assert/strict';
import { createThumbnailCache } from './thumbnail-cache.js';

const thumb = { naturalWidth: 64, naturalHeight: 64, complete: true, isConnected: false };

test('缓存的缩略图只交给一个挂载点，按最近使用顺序淘汰', () => {
  const cache = createThumbnailCache(2);
  cache.release('a', thumb);
  cache.release('b', { ...thumb });
  assert.equal(cache.take('a'), thumb);
  assert.equal(cache.take('a'), null);
  cache.release('a', thumb);
  cache.release('c', { ...thumb });
  assert.equal(cache.take('b'), null);
  assert.equal(cache.take('a'), thumb);
});

test('替换相同 URL 不重复计入像素，超过像素预算时回收', () => {
  const cache = createThumbnailCache(48, 8192);
  cache.release('a', thumb);
  cache.release('b', { ...thumb });
  cache.release('b', { ...thumb });
  assert.equal(cache.take('a'), thumb);
  cache.release('c', { ...thumb, naturalHeight: 100 });
  assert.equal(cache.take('b'), null);
  assert.ok(cache.take('c'));
});

test('忽略仍在页面中、未加载、过大和临时资源', () => {
  const cache = createThumbnailCache();
  for (const [url, patch] of [['blob:x', {}], ['data:image/png,', {}],
    ['full', { naturalWidth: 5000 }], ['broken', { naturalWidth: 0 }],
    ['loading', { complete: false }], ['active', { isConnected: true }]]) {
    cache.release(url, { ...thumb, ...patch });
    assert.equal(cache.take(url), null);
  }
});
