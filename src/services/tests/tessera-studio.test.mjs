import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import library from '../lib/local-python-program.cjs';

const projectDir = fileURLToPath(new URL('../../..', import.meta.url));
const servicePath = fileURLToPath(new URL('../tessera-studio.js', import.meta.url));

// 宿主 new Function 编译方式加载 service（同 pixel-atlas 先例）。
async function compile(run) {
  let source = (await readFile(servicePath, 'utf8')).replace(/^\s*import\s+.*$/gm, '').replace(/\bexport\s+default\s+/, 'module.exports = ');
  if (run) source = source.replace('library.createLocalPythonProgram({', 'createProgram({');
  const module = { exports: {} };
  return new Function('module', 'exports', 'createProgram', source + '\nreturn { handlers: module.exports, program };')(module, module.exports, definition => library.createLocalPythonProgram(definition, { run }));
}
function context(initial = {}) {
  const values = new Map(Object.entries(initial));
  const history = [];
  return { projectId: `tessera-test-${crypto.randomUUID()}`, projectDir,
    readConfig: key => values.get(key),
    updateConfig(name, update) { const value = update(values.get(name)); values.set(name, value); history.push({ name, ...value }); return value; },
    values, history };
}
const MODEL_BYTES = 95254426;
function fakeRun(_command, args, options = {}) {
  if (args.includes('validate')) return Promise.resolve(JSON.stringify({ result: { modelBytes: MODEL_BYTES } }));
  if (args.includes('install') && args.includes('--directory')) {
    options.onEvent?.({ stage: 'install', message: '模型下载中 1.0 / 90.8 MB', progress: 4.99 });
    options.onEvent?.({ stage: 'install', message: 'CLIP 文本编码器已缓存', progress: 99 });
    return Promise.resolve(JSON.stringify({ result: { modelPath: '/fixture/model/tessera-small-fp16.pt', modelBytes: MODEL_BYTES } }));
  }
  return Promise.resolve('');
}

test('宿主编译加载真实公共模块与四个 handler，初始为未配置', async () => {
  const { handlers } = await compile();
  assert.deepEqual(Object.keys(handlers), ['tessera_studio_status', 'tessera_studio_install', 'tessera_studio_start', 'tessera_studio_stop']);
  assert.equal((await handlers.tessera_studio_status({}, context())).status, 'unconfigured');
});

test('安装流程：相对路径拒绝、事件透传、就绪后展示模型大小且共用并发去重', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'tessera-studio-service-'));
  const ctx = context();
  let release; const gate = new Promise(resolve => { release = resolve; });
  const commands = [];
  const service = await compile(async (command, args, options = {}) => {
    commands.push({ command, args });
    if (args.includes('validate')) return fakeRun(command, args);
    if (args.includes('install') && args.includes('--directory')) {
      options.onEvent({ stage: 'install', progress: 50, message: 'fixture progress' });
      await gate;
      return fakeRun(command, args);
    }
    return '';
  });
  try {
    await assert.rejects(service.handlers.tessera_studio_install({ installDir: 'relative' }, ctx), /绝对路径/);
    const responses = await Promise.all([1, 2].map(() => service.handlers.tessera_studio_install({ installDir: directory, pythonCommand: 'python3' }, ctx)));
    assert.ok(responses.every(value => value.status === 'installing'));
    // 热重载后的新模块实例共享公共工厂的运行状态
    const reloaded = await compile(async (command, args, options = {}) => { commands.push({ command, args }); return fakeRun(command, args, options); });
    assert.equal((await reloaded.handlers.tessera_studio_status({}, ctx)).status, 'installing');
    release(); await (await service.program(ctx)).whenIdle(ctx);
    const ready = await reloaded.handlers.tessera_studio_status({}, ctx);
    assert.equal(ready.status, 'ready');
    assert.match(ready.message, /MB/);
    assert.equal(ctx.values.get('tessera-studio.json').modelBytes, MODEL_BYTES);
    assert.equal(commands.filter(value => value.args.includes('venv')).length, 1);
    assert.equal(commands[0].command, 'python3');
    assert.ok(ctx.history.some(value => value.stage === 'install' && value.progress === 50));
    assert.ok(ctx.values.has('tessera-studio.json'));
  } finally {
    release();
    await (await service.program(ctx)).whenIdle(ctx);
    await rm(directory, { recursive: true, force: true });
  }
});

test('未就绪启动被拒绝；stop 无实例时清空持久化服务器记录', async () => {
  const service = await compile(fakeRun);
  await assert.rejects(service.handlers.tessera_studio_start({}, context()), /尚未就绪/);
  const ctx = context({ 'tessera-studio-server.json': { port: 7999, installDir: '/gone', pid: 1, fingerprint: 'abc' } });
  const result = await service.handlers.tessera_studio_stop({}, ctx);
  assert.deepEqual(result, { stopped: false });
  assert.equal(ctx.values.get('tessera-studio-server.json').port, undefined);
});

test('孤儿复用：就绪 + 指纹一致 + 健康检查通过即返回持久化端口', async () => {
  // 空 installDir 的指纹 = sha1('app.py') 截断（缺文件按空内容计入）
  const fingerprint = createHash('sha1').update('app.py').digest('hex').slice(0, 12);
  const ctx = context({
    'tessera-studio.json': { status: 'ready', installDir: '/fixture', modelBytes: MODEL_BYTES, progress: 100 },
    'tessera-studio-server.json': { port: 7999, installDir: '/fixture', pid: 424242, fingerprint },
  });
  const service = await compile(fakeRun);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    if (/^http:\/\/127\.0\.0\.1:7999\//.test(String(url))) return { ok: true, text: async () => '<title>Tessera Pixel Studio</title>' };
    return { ok: false, text: async () => '' };
  };
  try {
    const first = await service.handlers.tessera_studio_start({}, ctx);
    assert.deepEqual(first, { url: 'http://127.0.0.1:7999/', reused: true, restored: true });
    // 二次调用走进程内 entry（同 URL）
    const second = await service.handlers.tessera_studio_start({}, ctx);
    assert.equal(second.url, 'http://127.0.0.1:7999/');
    assert.equal(second.reused, true);
    // 指纹漂移（vendor 重装过）→ 不复用，直接走冷启动失败路径（spawn 目录不存在）
    const drifted = context({
      'tessera-studio.json': { status: 'ready', installDir: '/fixture', modelBytes: MODEL_BYTES, progress: 100 },
      'tessera-studio-server.json': { port: 7999, installDir: '/fixture', pid: 424242, fingerprint: 'drifted00000' },
    });
    await assert.rejects(service.handlers.tessera_studio_start({ timeoutMs: 4000 }, drifted), /启动失败/);
    // 健康检查失败同样不复用
    globalThis.fetch = async () => ({ ok: false, text: async () => '' });
    await assert.rejects(service.handlers.tessera_studio_start({ timeoutMs: 4000 }, ctx), /启动失败/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
