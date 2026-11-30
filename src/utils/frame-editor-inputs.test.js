import assert from 'node:assert/strict';
import { test } from 'node:test';
import { projectFrameEditorState, retainHiddenFrameEditorAssets } from './frame-editor-inputs.js';

test('disconnecting saved videos keeps connected and local assets and restores edits on reconnect', () => {
  const first = '/first.mp4';
  const second = '/second.mp4';
  const assets = [
    { id: 'first', kind: 'video', source: { httpUrl: first }, frames: [{ uid: 'edited' }] },
    { id: 'second', kind: 'video', source: { httpUrl: second }, frames: [] },
    { id: 'local', kind: 'video', source: { httpUrl: '/uploaded.mp4' }, frames: [] },
  ];
  const importedInputs = [first, second];
  const state = { assets, importedInputs };

  const { snapshot, hiddenAssets } = projectFrameEditorState(state, [second]);
  assert.deepEqual(snapshot.assets.map(({ id }) => id), ['second', 'local']);
  assert.deepEqual(snapshot.importedInputs, importedInputs);
  const closed = retainHiddenFrameEditorAssets(snapshot, hiddenAssets);
  assert.deepEqual(projectFrameEditorState(closed, []).snapshot.assets.map(({ id }) => id), ['local']);
  const reconnected = projectFrameEditorState(closed, importedInputs).snapshot;
  assert.deepEqual(reconnected.assets.map(({ id }) => id), ['first', 'second', 'local']);
  assert.deepEqual(reconnected.assets[0].frames, assets[0].frames);
});

test('closing a partially disconnected image sequence preserves hidden frames and visible edits', () => {
  const first = '/frame-1.png';
  const second = '/frame-2.png';
  const hiddenFrame = { uid: '1', upstreamUrl: first, editParams: { brightness: 10 } };
  const visibleFrame = { uid: '2', upstreamUrl: second };
  const asset = { id: 'images', kind: 'images', name: 'frame-1.png (+1)', frames: [hiddenFrame, visibleFrame] };
  const state = { assets: [asset], importedInputs: [first, second] };

  const { snapshot, hiddenAssets } = projectFrameEditorState(state, [second]);
  assert.equal(snapshot.assets[0].name, 'frame-2.png');
  assert.deepEqual(snapshot.assets[0].frames, [visibleFrame]);
  const edited = { ...visibleFrame, editParams: { brightness: 20 } };
  snapshot.assets[0].frames = [edited];
  const closed = retainHiddenFrameEditorAssets(snapshot, hiddenAssets);
  assert.deepEqual(closed.assets[0], { ...asset, frames: [hiddenFrame, edited] });
});

test('legacy image groups match URL order using their original frame indices', () => {
  const first = '/frame-10.png';
  const second = '/frame-2.png';
  const asset = {
    id: 'legacy',
    kind: 'images',
    name: 'frame-10.png (+1)',
    frames: [{ uid: 'a', originalIndex: 1 }, { uid: 'b', originalIndex: 0 }],
  };
  const { snapshot } = projectFrameEditorState({ assets: [asset], importedInputs: [first, second] }, [second]);
  assert.deepEqual(snapshot.assets[0].frames, [{ uid: 'b', originalIndex: 0, upstreamUrl: second }]);
});
