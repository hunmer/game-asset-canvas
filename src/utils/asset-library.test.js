import test from 'node:test';
import assert from 'node:assert/strict';
import { getAssetType, getAssetText, sanitizeFsName } from './asset-library.js';

test('getAssetType 按 type/mimeType/扩展名识别文本素材', () => {
  assert.equal(getAssetType({ type: 'text' }), 'text');
  assert.equal(getAssetType({ type: 'image' }), 'image');
  assert.equal(getAssetType({ name: '设定.md' }), 'text');
  assert.equal(getAssetType({ url: 'http://x/a.txt?query' }), 'text');
  assert.equal(getAssetType({ mimeType: 'text/markdown' }), 'text');
  assert.equal(getAssetType({ name: 'a.png' }), 'image');
});

test('sanitizeFsName 剔除路径分隔与 Windows 保留字符', () => {
  assert.equal(sanitizeFsName('a/b\\c:d*e?f"g<h>i|j'), 'a_b_c_d_e_f_g_h_i_j');
  assert.equal(sanitizeFsName('con<trol>\u0000x'), 'con_trol__x');
});

test('sanitizeFsName 去首尾空白与点，空名返回空串', () => {
  assert.equal(sanitizeFsName('  名字  '), '名字');
  assert.equal(sanitizeFsName('.隐藏'), '隐藏');
  assert.equal(sanitizeFsName('末尾点.'), '末尾点');
  assert.equal(sanitizeFsName('...'), '');
  assert.equal(sanitizeFsName(undefined), '');
});

test('sanitizeFsName 按 UTF-8 字节截断且不切出乱码', () => {
  // 6 个汉字 18 字节，maxBytes=10 时应保留 3 个汉字（9 字节）
  assert.equal(sanitizeFsName('一二三四五六', 10), '一二三');
  // ASCII 按字节直切
  assert.equal(sanitizeFsName('abcdefghij', 5), 'abcde');
  // 未超长原样返回
  assert.equal(sanitizeFsName('名字', 120), '名字');
});

test('getAssetText 优先 text 字段，回退 content', () => {
  assert.equal(getAssetText({ text: 'a', content: 'b' }), 'a');
  assert.equal(getAssetText({ content: 'b' }), 'b');
  assert.equal(getAssetText({}), '');
});
