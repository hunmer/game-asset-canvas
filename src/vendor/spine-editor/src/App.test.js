import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const source = fs.readFileSync(new URL('./App.jsx', import.meta.url), 'utf8');

test('viewer initialization depends on the asset URL signature, not the assets object identity', () => {
  assert.match(source, /getSpineAssetsSignature/);
  assert.doesNotMatch(source, /useEffect\(.*\[open, assets,/);
});

test('reskin state persists to the host node via save-state notifications', () => {
  assert.match(source, /notifyHost\('save-state', \{ reskinLogs: persisted \}\)/);
  assert.match(source, /notifyHost\('save-state', \{ reskinEditorData: data \}\)/);
});

test('mask repaint goes through the host RPC instead of an embedded paint dialog', () => {
  assert.match(source, /invokeHost\('maskPaint', \{ imageSrc: maskPaintRequest\.image\?\.src \|\| '' \}\)/);
  assert.doesNotMatch(source, /mode="binary-mask"/);
  assert.match(source, /repaintRegionMask/);
});

test('reskin panel receives the current animation for scoped part replacement', () => {
  assert.match(source, /currentAnimation=\{animation\}/);
  assert.match(source, /cutoutWorkflowId=\{canvasSettings\.imageEnchanterWorkflowId\}/);
});

test('right sidebar is resizable and the log tab has no icon', () => {
  assert.match(source, /<ResizablePanelGroup direction="horizontal"/);
  assert.match(source, /<ResizableHandle withHandle/);
  assert.match(source, /id="spine-right-panel"/);
  assert.doesNotMatch(source, /<ScrollText/);
});

test('toolbar exposes an explicit bone drag toggle limited to pose mode', () => {
  assert.match(source, /aria-pressed=\{boneDragEnabled/);
  assert.match(source, /开启骨骼拖拽/);
  assert.match(source, /setBoneDragEnabled\(enabled && mode === 'pose'\)/);
});

test('viewer body selection activates the bone tree and exposes nearby quick actions', () => {
  assert.match(source, /ref=\{boneActionsRef\}/);
  assert.match(source, /aria-label="切换移动骨骼模式"/);
  assert.match(source, /aria-label="切换自由旋转模式"/);
  assert.match(source, /activateBoneManipulationMode\('move'\)/);
  assert.match(source, /activateBoneManipulationMode\('rotate'\)/);
  assert.match(source, /gizmo\.flashBoneGroup\(boneValue\)/);
});

test('editor exports screenshot, video and the Spine trio back to the canvas', () => {
  assert.match(source, /notifyHost\('save-image', \{ url, fileName \}\)/);
  assert.match(source, /notifyHost\('save-video', \{ url, fileName: recordPreview\.fileName \}\)/);
  assert.match(source, /notifyHost\('save-spine', \{ name: raw\.name, skel: skelUrl, atlas: atlasUrl, png: pngUrl \}\)/);
  assert.match(source, /导出三件套到画布/);
});

test('spine download zips the trio with the npm jszip runtime', () => {
  assert.match(source, /import JSZip from 'jszip'/);
  assert.match(source, /new JSZip\(\)/);
  assert.doesNotMatch(source, /getJSZip/);
});

test('standalone mode opens local spine files without the host bridge', () => {
  assert.match(source, /openLocalFiles/);
  assert.match(source, /\.atlas/);
  assert.doesNotMatch(source, /srcFileUrl/);
});
