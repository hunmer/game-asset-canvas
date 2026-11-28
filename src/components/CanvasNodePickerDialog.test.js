import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { applyNodePickerFilters, buildNodePickerTypeOptions, filterNodePickerItems } from '../utils/node-picker.js';

// 执行组件的真实状态逻辑，模拟 React 的依赖比较和 effect 提交，不依赖宿主 UI。
const source = readFileSync(new URL('./CanvasNodePickerDialog.jsx', import.meta.url), 'utf8')
  .replace(/import[\s\S]*?from\s+'[^']+';/g, '')
  .replace('export default function CanvasNodePickerDialog', 'function CanvasNodePickerDialog');
const logic = source.slice(0, source.indexOf('  return (\n    <Dialog'));

function mount() {
  const slots = [];
  let index, dirty, effects, state;
  const bindings = {
    applyNodePickerFilters, buildNodePickerTypeOptions, filterNodePickerItems,
    useState(initialValue) {
      const slot = slots[index++] ||= { value: initialValue };
      return [slot.value, (value) => {
        const next = typeof value === 'function' ? value(slot.value) : value;
        if (!Object.is(next, slot.value)) { slot.value = next; dirty = true; }
      }];
    },
    useMemo(factory, deps) {
      const slot = slots[index++] ||= {};
      if (!slot.deps || deps.some((value, i) => !Object.is(value, slot.deps[i]))) {
        slot.value = factory(); slot.deps = deps;
      }
      return slot.value;
    },
    useEffect(effect, deps) {
      const slot = slots[index++] ||= {};
      if (!slot.deps || deps.some((value, i) => !Object.is(value, slot.deps[i]))) {
        slot.deps = deps; effects.push(effect);
      }
    },
  };
  const render = new Function(...Object.keys(bindings), `${logic}
    return { query, selected, activeTypes, outputMode, filtered, setQuery, toggleSelected, toggleType, setOutputMode };
  }
  return CanvasNodePickerDialog;`)(...Object.values(bindings));
  return {
    get state() { return state; },
    render(props) {
      for (let attempt = 0; attempt < 15; attempt++) {
        index = 0; dirty = false; effects = [];
        state = render(props);
        effects.forEach((effect) => effect());
        if (!dirty) return state;
      }
      assert.fail('picker state updates did not settle');
    },
  };
}

const items = [
  { id: 'image', title: '图片', typeLabel: '图', hasOutput: true },
  { id: 'text', title: '文本', typeLabel: '文', hasOutput: false },
];

test('omitted selection and items settle when the dialog opens', () => {
  const picker = mount();
  picker.render({ open: true });
  assert.equal(picker.state.selected.size, 0);
  assert.equal(picker.state.outputMode, 'all');
});

test('rerenders preserve search, selection and dropdown filters without initialSelectedIds', () => {
  const picker = mount();
  const props = { open: true, items };
  picker.render(props);
  assert.equal(picker.state.outputMode, 'has');
  picker.state.setQuery('文本');
  picker.state.toggleSelected('text', true);
  picker.state.toggleType('文', true);
  picker.state.setOutputMode('none');
  picker.render(props);
  picker.render(props);
  assert.equal(picker.state.query, '文本');
  assert.deepEqual([...picker.state.selected], ['text']);
  assert.deepEqual([...picker.state.activeTypes], ['文']);
  assert.equal(picker.state.outputMode, 'none');
  assert.deepEqual(picker.state.filtered.map((item) => item.id), ['text']);
});

test('reopening resets filters and restores the initial selection', () => {
  const picker = mount();
  const props = { open: true, items, initialSelectedIds: ['image'] };
  picker.render(props);
  picker.state.toggleSelected('image', false);
  picker.state.setQuery('文本');
  picker.state.toggleType('文', true);
  picker.state.setOutputMode('all');
  picker.render({ ...props, open: false });
  picker.render(props);
  assert.equal(picker.state.query, '');
  assert.equal(picker.state.activeTypes.size, 0);
  assert.equal(picker.state.outputMode, 'has');
  assert.deepEqual([...picker.state.selected], ['image']);
});
