import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const source = fs.readFileSync(new URL('./SpineEditorDialog.jsx', import.meta.url), 'utf8');

test('shell is an iframe loader: no PIXI/spine runtime imports remain on the host', () => {
  assert.match(source, /<iframe/);
  assert.match(source, /vendor\/spine-editor\/dist\/index\.html/);
  assert.doesNotMatch(source, /from ['"]\.\.\/spine\//);
  assert.doesNotMatch(source, /loadSpineRuntime/);
  assert.doesNotMatch(source, /SpineEditorApp/);
  assert.doesNotMatch(source, /ReskinPanel/);
});

test('shell builds the app URL from the project id in srcFileUrl', () => {
  assert.ok(source.includes('/api/mini-apps/'));
  assert.ok(source.includes('vendor/spine-editor'));
});

test('shell forwards spine:ready with an init payload carrying assets and reskin state', () => {
  assert.match(source, /postToIframe\('spine:init', \{/);
  assert.match(source, /reskinEditorData: initData \|\| null/);
  assert.match(source, /reskinLogs: initLogs \|\| null/);
  assert.match(source, /editImageWorkflowId/);
  assert.match(source, /imageEnchanterWorkflowId/);
  assert.match(source, /editImageModels/);
});

test('shell answers generic spine:invoke RPC requests with a response', () => {
  assert.match(source, /spine:invoke-response/);
  assert.match(source, /invokeHandlersRef\.current\[method\]/);
  for (const method of ['uploadFile', 'fetchUrl', 'callPluginTool', 'invokeService', 'generateImages', 'runWorkflow', 'runCutout', 'reskinComplete', 'maskPaint', 'openGallery']) {
    assert.ok(source.includes(`${method}: async`), `missing RPC handler: ${method}`);
  }
});

test('runCutout RPC injects the host runWorkflowFn before delegating', () => {
  assert.match(source, /runCutout\(mode, inputUrls, modeParams \|\| \{\}, \{ \.\.\.\(ctx \|\| \{\}\), runWorkflowFn: runWorkflow \}\)/);
});

test('shell maps editor exports onto node callbacks (image/video/spine trio)', () => {
  assert.match(source, /callbacksRef\.current\.onSave\?\.\(\[p\.url\]\)/);
  assert.match(source, /callbacksRef\.current\.onExportVideo\?\.\(p\.url\)/);
  assert.match(source, /callbacksRef\.current\.onExportSpine\?\.\(/);
  assert.match(source, /callbacksRef\.current\.onReskinComplete\?\.\(reskinAssets\)/);
});

test('shell persists reskin state and forwards host config changes to the iframe', () => {
  assert.match(source, /onReskinDataChange\?\.\(p\.reskinEditorData\)/);
  assert.match(source, /onReskinLogsChange\?\.\(p\.reskinLogs\)/);
  assert.match(source, /onAnyConfigChanged/);
  assert.match(source, /spine:config-changed/);
});

test('mask repaint reuses the host MaskPaintDialog in binary-mask mode', () => {
  assert.match(source, /mode="binary-mask"/);
  assert.match(source, /maskPaintResolveRef/);
  assert.match(source, /蒙版绘制已取消/);
});

test('shell keeps same-origin message filtering', () => {
  assert.match(source, /event\.origin !== window\.location\.origin/);
  assert.match(source, /msg\.type\.startsWith\('spine:'\)/);
});
