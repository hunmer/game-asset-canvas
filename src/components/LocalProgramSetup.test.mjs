import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(new URL('../../../../../../../apps/web/package.json', import.meta.url));
const babel = require('@babel/standalone');
const tick = () => new Promise(resolve => setImmediate(resolve));

// 小型 hook 驱动器：通过实际 JSX 事件验证服务边界，不依赖浏览器与网络。
function mount(file, props, api) {
  const slots = [], effects = [], timers = new Map();
  let cursor = 0, timerId = 0;
  const react = {
    useState(initial) { const index = cursor++; if (!(index in slots)) slots[index] = initial; return [slots[index], value => { slots[index] = typeof value === 'function' ? value(slots[index]) : value; }]; },
    useRef(initial) { const index = cursor++; return slots[index] ||= { current: initial }; },
    useCallback(fn) { return fn; },
    useEffect(effect, dependencies) {
      const index = cursor++;
      const previous = slots[index];
      if (!previous || dependencies.some((value, i) => value !== previous.dependencies[i])) {
        previous?.cleanup?.();
        const record = { dependencies };
        slots[index] = record;
        effects.push(() => { record.cleanup = effect(); });
      }
    },
  };
  const jsx = (type, values) => ({ type, props: values });
  const source = readFileSync(new URL(file, import.meta.url), 'utf8');
  const code = babel.transform(source, { presets: [['react', { runtime: 'automatic' }]], plugins: ['transform-modules-commonjs'] }).code;
  const module = { exports: {} };
  new Function('require', 'module', 'exports', 'window', 'setTimeout', 'clearTimeout', code)(name => {
    if (name === 'react') return react;
    if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
    if (name === '@flow-spaces/ui') return { Download: 'download', Loader: 'loader', Search: 'search', FolderPicker: 'folder-picker', Sparkles: 'sparkles' };
    if (name.includes('NodeShell')) return { __esModule: true, default: 'shell' };
    if (name.includes('LocalProgramSetup')) return { __esModule: true, default: 'setup' };
    if (name.includes('TesseraStudioDialog')) return { __esModule: true, default: 'tessera-dialog' };
    if (name.includes('utils/constants')) return { NODE_TYPES: { pixelAtlasSearch: 'pixelAtlasSearch' } };
    if (name.includes('utils/workflow')) return { dedupeUrls: urls => [...new Set(urls)] };
    throw new Error(`未知依赖 ${name}`);
  }, module, module.exports, { AgentSpaces: api }, callback => { const id = ++timerId; timers.set(id, callback); return id; }, id => timers.delete(id));
  return {
    render() { cursor = 0; const tree = module.exports.default(props); while (effects.length) effects.shift()(); return tree; },
    async poll() { const [id, callback] = timers.entries().next().value; timers.delete(id); await callback(); },
    unmount() { for (const slot of slots) slot?.cleanup?.(); },
  };
}
function all(tree, predicate) {
  if (!tree || typeof tree !== 'object') return [];
  if (Array.isArray(tree)) return tree.flatMap(item => all(item, predicate));
  return [...(predicate(tree) ? [tree] : []), ...all(tree.props?.children, predicate)];
}
function text(tree) {
  if (typeof tree === 'string') return tree;
  if (Array.isArray(tree)) return tree.map(text).join('');
  return tree?.props ? text(tree.props.children) : '';
}
const button = (tree, label) => all(tree, el => el.type === 'button' && text(el) === label)[0];

test('公共安装组件可接入第二套服务，安装、进度、失败重试及就绪状态正确传播', async () => {
  const calls = [], statuses = [];
  let state = { status: 'unconfigured' }, fail = false;
  const api = { invokeService: async (name, input) => {
    calls.push([name, input]);
    if (name === 'other_status') return state;
    assert.equal(name, 'other_install');
    if (fail) throw new Error('测试安装失败');
    return state = { status: 'installing', progress: 15, message: '正在安装依赖' };
  } };
  const props = { statusService: 'other_status', installService: 'other_install', onStatusChange: state => statuses.push(state) };
  const view = mount('./LocalProgramSetup.jsx', props, api);
  view.render(); await tick();
  let tree = view.render();
  const inputs = all(tree, el => el.type === 'input');
  inputs[0].props.onChange({ target: { value: 'D:/OtherProgram' } });
  inputs[1].props.onChange({ target: { value: 'D:/Python/python.exe' } });
  tree = view.render();
  fail = true;
  await button(tree, '安装并准备环境').props.onClick();
  assert.equal(statuses.at(-1).status, 'error');
  assert.match(text(view.render()), /测试安装失败/);
  fail = false;
  await button(view.render(), '重试安装').props.onClick();
  assert.deepEqual(calls.at(-1), ['other_install', { installDir: 'D:/OtherProgram', pythonCommand: 'D:/Python/python.exe' }]);
  tree = view.render();
  assert.equal(all(tree, el => el.type === 'progress')[0].props.value, 15);
  state = { status: 'ready', installDir: 'D:/OtherProgram' };
  await view.poll(); tree = view.render();
  assert.match(text(tree), /本地程序已就绪/);
  assert.equal(statuses.at(-1).status, 'ready');
  assert.equal(all(tree, el => el.type === 'input').length, 0);
  view.unmount();
});

test('重装请求立即关闭业务入口，卸载后忽略晚到响应', async () => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const statuses = [];
  const view = mount('./LocalProgramSetup.jsx', {
    statusService: 'status', installService: 'install', onStatusChange: state => statuses.push(state),
  }, { invokeService: async name => name === 'status' ? { status: 'ready', installDir: 'D:/Program' } : gate });
  view.render(); await tick();
  button(view.render(), '安装设置').props.onClick();
  const pending = button(view.render(), '检查 / 安装到此目录').props.onClick();
  assert.equal(statuses.at(-1).status, 'installing');
  await view.poll();
  assert.equal(statuses.at(-1).status, 'installing');
  const count = statuses.length;
  view.unmount();
  release({ status: 'ready' });
  await pending;
  assert.equal(statuses.length, count);
});

test('像素工作室节点无表单：门禁保留，编辑器导出追加去重写入输出', async () => {
  const updates = [];
  const view = mount('./nodes/TesseraStudioNode.jsx', {
    id: 'node',
    data: { output: { images: ['u1'] }, onUpdate: patch => updates.push(patch) },
  }, { invokeService: async () => { throw new Error('节点本体不应触发服务调用'); } });
  let tree = view.render();
  // 节点本体无任何搜索/生成表单（vendor 铁律：交互一律在 iframe 工作室里）
  assert.equal(all(tree, el => el.type === 'form' || el.type === 'input').length, 0);
  assert.equal(all(tree, el => el.type === 'img').length, 1); // 旧输出 u1 仍在预览
  assert.match(text(tree), /产出预览/);
  const shell = all(tree, el => el.type === 'shell')[0];
  assert.equal(shell.props.toolbarActions[0].label, '打开工作室');
  assert.equal(shell.props.toolbarActions[0].disabled, true);
  let setup = all(tree, el => el.type === 'setup')[0];
  assert.equal(setup.props.statusService, 'tessera_studio_status');
  assert.equal(setup.props.installService, 'tessera_studio_install');
  setup.props.onStatusChange({ status: 'ready' });
  tree = view.render();
  const open = button(tree, '👾 打开像素工作室');
  assert.equal(open.props.disabled, false);
  await open.props.onClick();
  let dialog = all(view.render(), el => el.type === 'tessera-dialog')[0];
  assert.equal(dialog.props.open, true);
  // 工作室导出（url 去重 + 旧输出保留）
  await dialog.props.onSave(['u2', 'u1']);
  assert.deepEqual(updates, [{ status: 'done', output: { images: ['u1', 'u2'] }, error: undefined }]);
  dialog = all(view.render(), el => el.type === 'tessera-dialog')[0];
  await dialog.props.onClose();
  assert.equal(all(view.render(), el => el.type === 'tessera-dialog')[0].props.open, false);
  // 失去就绪态后按钮再次关闭
  setup = all(view.render(), el => el.type === 'setup')[0];
  setup.props.onStatusChange({ status: 'installing' });
  assert.equal(button(view.render(), '👾 打开像素工作室').props.disabled, true);
  view.unmount();
});
