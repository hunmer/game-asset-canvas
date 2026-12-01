import assert from 'node:assert/strict';
import test from 'node:test';
import { retainHiddenFrameEditorAssets } from './frame-editor-inputs.js';
import {
  extractFrameEditorVideo,
  loadFrameEditorState,
  persistFrameEditorSnapshot,
  resolveFrameEditorSnapshot,
  saveFrameEditorBlob,
  storeFrameEditorState,
} from './frame-editor-storage.js';

const origin = 'http://localhost:3000';
globalThis.window = { location: { origin } };
const host = {
  dataFileUrl: (path) => `${origin}/api/mini-apps/test/data/file?path=${encodeURIComponent(path)}&token=current`,
};

test('saves new files and migrates base64 masks in hidden frames without changing the old snapshot', async () => {
  const originalBlob = new Blob(['frame'], { type: 'image/png' });
  const mask = 'data:image/png;base64,bWFzaw==';
  const hidden = {
    uid: 'hidden',
    original: { dataUrl: 'data:image/png;base64,b3JpZw==' },
    edited: null,
    editBrushMaskUrl: mask,
  };
  const asset = {
    id: 'asset',
    source: { name: 'video.mp4', dataPath: 'frame-editor/source.mp4' },
    frames: [{
      uid: 'visible',
      selected: true,
      grayscaleSig: [1, 2, 3],
      original: { blob: originalBlob },
      edited: { blob: originalBlob },
      editBrushMaskUrl: mask,
    }, {
      uid: 'ffmpeg',
      original: { httpUrl: host.dataFileUrl('video-frames/batch/frame-00000001.png') },
      edited: null,
    }],
  };
  const combined = retainHiddenFrameEditorAssets(
    { assets: [asset] }, [{ asset, index: 0, hiddenFrames: [{ frame: hidden, frameIndex: 1 }] }],
  );
  const contents = [];
  const saved = await persistFrameEditorSnapshot(host, combined, async (blob, name) => {
    contents.push(await blob.text());
    return { dataPath: `frame-editor/${name}` };
  });
  assert.deepEqual(contents, ['frame', 'orig', 'mask']);
  const [visible, hiddenSaved, ffmpeg] = saved.assets[0].frames;
  assert.equal(visible.selected, true);
  assert.deepEqual(visible.original, visible.edited);
  assert.deepEqual(visible.brushMask, hiddenSaved.brushMask);
  assert.deepEqual(ffmpeg.original, { dataPath: 'video-frames/batch/frame-00000001.png' });
  assert.doesNotMatch(JSON.stringify(saved), /base64|grayscaleSig|token|"blob"/);
  assert.equal(hidden.editBrushMaskUrl, mask);
  assert.equal(asset.frames[0].original.blob, originalBlob);

  const resolved = await resolveFrameEditorSnapshot(host, saved);
  assert.equal(resolved.assets[0].source.httpUrl, host.dataFileUrl('frame-editor/source.mp4'));
  assert.equal(resolved.assets[0].frames[1].brushMask.httpUrl, host.dataFileUrl(hiddenSaved.brushMask.dataPath));
  const resaved = await persistFrameEditorSnapshot(host, resolved, async () => assert.fail('file was uploaded again'));
  assert.deepEqual(resaved, saved);
});

test('persists a local video through the MiniApp file API', async () => {
  const blob = new Blob(['video'], { type: 'video/mp4' });
  let written;
  const result = await saveFrameEditorBlob({
    ...host,
    saveDataFile: async (path, bytes) => {
      written = path;
      assert.equal(bytes, blob);
      return { ok: true };
    },
  }, blob, 'video.mp4');
  assert.match(written, /^frame-editor\/[^/]+-video\.mp4$/);
  assert.deepEqual(result, { dataPath: written });
});

test('keeps small workspaces inline and saves large snapshots behind a private MiniApp URL', async (t) => {
  const workspace = { version: 1, activeAssetId: 'video', importedInputs: [], assets: [] };
  assert.equal(await storeFrameEditorState({}, workspace), workspace);

  const large = {
    ...workspace,
    assets: [{
      id: 'video',
      frames: Array.from({ length: 1000 }, (_, i) => ({
        uid: String(i),
        original: { dataPath: `video-frames/session/frame-${i}.png` },
        selected: i % 2 === 0,
      })),
    }],
  };
  const saveDataFile = t.mock.fn(async (path, json) => {
    assert.match(path, /^frame-editor\/snapshots\/.+\.json$/);
    assert.deepEqual(JSON.parse(json), large);
    return { ok: true };
  });
  const saved = await storeFrameEditorState({ ...host, saveDataFile }, large);
  assert.match(saved.snapshotUrl, /^\/api\/mini-apps\/test\/data\/content\?path=/);
  assert.doesNotMatch(saved.snapshotUrl, /token/);
  assert.ok(Buffer.byteLength(JSON.stringify(saved)) <= 16 * 1024);
  assert.ok(saved.assets[0].frames.length > 0);
  assert.ok(saved.assets[0].frames.length < large.assets[0].frames.length);

  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url.href, origin + saved.snapshotUrl);
    assert.equal(options.headers.Authorization, 'Bearer current');
    return Response.json({ content: JSON.stringify(large) });
  });
  assert.deepEqual(await loadFrameEditorState(host, saved), { snapshot: large, usedFallback: false });
  assert.equal(await storeFrameEditorState({ ...host, saveDataFile }, large, saved, large), saved);
  assert.equal(saveDataFile.mock.callCount(), 1);
});

test('falls back to the node assets on fetch, HTTP or snapshot format failures', async (t) => {
  const inline = { version: 1, assets: [{ id: 'video', frames: [] }] };
  const state = { ...inline, snapshotUrl: 'https://snapshot.example/editor.json' };
  const responses = [
    () => { throw new Error('offline'); },
    () => new Response(null, { status: 404 }),
    () => Response.json({ version: 1, assets: [{}] }),
    () => new Response('invalid JSON'),
  ];
  const fetch = t.mock.method(globalThis, 'fetch', async (_url, options) => {
    assert.equal(options.headers, undefined);
    return responses.shift()();
  });
  assert.deepEqual(await loadFrameEditorState(host, inline), { snapshot: inline, usedFallback: false });
  assert.equal(fetch.mock.callCount(), 0);
  for (let i = 0; i < 4; i++) {
    assert.deepEqual(await loadFrameEditorState(host, state), { snapshot: inline, usedFallback: true });
  }
});

test('passes the time range and exact count to FFmpeg, then resolves MiniApp URLs with the current token', async () => {
  const signal = new AbortController().signal;
  const request = { source: { httpUrl: '/static/uploads/input.mp4' }, name: 'input.mp4', start: 1, end: 2.5, count: 30 };
  const frames = Array.from({ length: 30 }, (_, index) => `video-frames/batch/frame-${index + 1}.png`);
  const backend = {
    ...host,
    callPluginTool: async (plugin, tool, args, options) => {
      assert.equal(plugin, 'workflow.ffmpeg');
      assert.equal(tool, 'ffmpeg_extract_frames');
      assert.equal(args.mode, 'count');
      assert.equal(args.startTime, 1);
      assert.equal(args.endTime, 2.5);
      assert.equal(args.count, 30);
      assert.equal(args.outputFormat, 'png');
      assert.equal(options.signal, signal);
      return { success: true, data: { outputFormat: 'png', frames } };
    },
  };
  const result = await extractFrameEditorVideo(backend, request, signal);
  assert.deepEqual(result.frames, frames.map(host.dataFileUrl));
  assert.equal(result.sourceUrl, request.source.httpUrl);
  await assert.rejects(extractFrameEditorVideo({
    ...host,
    callPluginTool: async () => ({ success: true, data: { outputFormat: 'png', frames: frames.slice(1) } }),
  }, request, signal), /未返回所需数量/);
});
