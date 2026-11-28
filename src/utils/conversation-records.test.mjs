import assert from 'node:assert/strict';
import test from 'node:test';
import { conversationRecords, recordParams } from './conversation-records.js';

test('orders records chronologically and resolves group executions to existing template nodes', () => {
  const nodes = [{ id: 'a' }, { id: 'b' }];
  const history = [
    { id: 'new', nodeId: 'a', createdAt: 30 },
    { id: 'other-page', nodeId: 'c', createdAt: 10 },
    { id: 'group', nodeId: 'instance-a', templateNodeId: 'a', createdAt: 20 },
    { id: 'old', nodeId: 'b', createdAt: 10 },
  ];
  const records = conversationRecords(history, nodes);
  assert.deepEqual(records.map((record) => record.id), ['old', 'group', 'new']);
  assert.equal(records[1].editorNodeId, 'a');
  assert.equal(nodes.length, 2);
  assert.equal(history[0].id, 'new');
});

test('restores recorded form parameters without replacing historical input with current form values', () => {
  const snapshot = { prompt: 'old', aspect: '3:4', pickedPrompt: 'preset' };
  assert.deepEqual(recordParams({ nodeParams: snapshot }, { prompt: 'new', aspect: '1:1' }), snapshot);
});

test('accepts ISO dates and puts newest entries last when timestamps tie or are absent', () => {
  const nodes = [{ id: 'a' }];
  const history = [
    { id: 'a-new', nodeId: 'a', createdAt: '2026-11-28T11:00:00Z' },
    { id: 'z-old', nodeId: 'a', createdAt: '2026-11-28T10:00:00Z' },
  ];
  assert.deepEqual(conversationRecords(history, nodes).map((item) => item.id), ['z-old', 'a-new']);
  for (const createdAt of [123, undefined]) {
    assert.deepEqual(conversationRecords(history.map((item) => ({ ...item, createdAt })), nodes)
      .map((item) => item.id), ['z-old', 'a-new']);
  }
});

test('shows persisted local-tool versions and avoids duplicating generation history', () => {
  const nodes = [{ id: 'local', type: 'pixelFx', data: { versions: [
    { id: 'v1', createdAt: 10, params: { effectId: 'old' }, output: { images: ['old.png'] } },
    { id: 'v2', createdAt: 20, params: { effectId: 'new' }, output: { images: ['new.png'] } },
  ] } }];
  const records = conversationRecords([{ id: 'history', nodeId: 'local', createdAt: 20, images: ['new.png'] }], nodes);
  assert.equal(records.length, 2);
  assert.equal(records[0].nodeParams.effectId, 'old');
  assert.equal(records[1].id, 'history');
});

test('old history restores resolved prompt and clears current preset to prevent duplicate prompt submission', () => {
  const params = recordParams({ prompt: 'old prompt', model: 'old-model' }, {
    prompt: 'new', pickedPrompt: 'current preset', pickedItem: { id: 'preset' }, model: 'new-model', size: '1k',
  });
  assert.equal(params.prompt, 'old prompt');
  assert.equal(params.pickedPrompt, '');
  assert.equal(params.pickedItem, null);
  assert.equal(params.model, 'old-model');
  assert.equal(params.size, '1k');
});
