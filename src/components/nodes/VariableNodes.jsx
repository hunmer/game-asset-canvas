import { useEffect, useState } from 'react';
import { Position, useUpdateNodeInternals } from '@xyflow/react';
import { Button } from '@flow-spaces/ui';
import FileUpload from '../FileUpload';
import FloatingHandle from './FloatingHandle';
import NodeShell from './NodeShell';
import { genId } from '../../utils/canvas-id';
import { NODE_TYPES } from '../../utils/constants';
import {
  VARIABLE_TYPES, PREFERRED_INPUT, OTHERWISE_OUTPUT, fieldHandle, branchHandle, inputSourceGroupImage, selectorBranch,
} from '../../utils/canvas-variables';

const CONTROL = 'min-w-0 rounded border border-border bg-background px-2 py-1 text-xs';

function TypeSelect({ value, onChange, label }) {
  return <select aria-label={label} className={CONTROL} value={value} onChange={(event) => onChange(event.target.value)}>
    {Object.entries(VARIABLE_TYPES).map(([type, name]) => <option key={type} value={type}>{name}</option>)}
  </select>;
}

function OptionsEditor({ options = [], onChange, label }) {
  const text = options.map(({ label, value }) => label === value ? value : `${label}|${value}`).join('\n');
  return <textarea
    key={text}
    aria-label={label}
    className={CONTROL}
    rows={3}
    defaultValue={text}
    placeholder="每行一个选项，可写为 名称|值"
    onBlur={(event) => {
      if (event.target.value === text) return;
      const next = new Map();
      for (const line of event.target.value.split('\n')) {
        const [label, value = label] = line.split('|').map((part) => part.trim());
        if (value && !next.has(value)) next.set(value, { label: label || value, value });
      }
      onChange([...next.values()]);
    }}
  />;
}

function VariableValue({ nodeId, field, label, onChange }) {
  const value = field.value || '';
  if (field.type === 'image') {
    return <FileUpload nodeId={nodeId} value={value ? [value] : []} max={1}
      placeholder={`上传${label}`} onChange={(urls) => onChange(urls[0] || '')} />;
  }
  if (field.type === 'select') {
    return <select aria-label={label} className={CONTROL} value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">{`请选择${label}`}</option>
      {(field.options || []).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>;
  }
  if (field.type === 'text') {
    return <textarea aria-label={label} className={CONTROL} rows={2} value={value} onChange={(event) => onChange(event.target.value)} />;
  }
  return <MediaValue type={field.type} value={value} label={label} onChange={onChange} />;
}

function MediaValue({ type, value, label, onChange }) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  return <div className="grid gap-1">
    <input aria-label={`${label}地址`} className={CONTROL} value={value} disabled={uploading}
      placeholder="粘贴媒体地址" onChange={(event) => onChange(event.target.value)} />
    <input type="file" aria-label={`上传${label}`} accept={`${type}/*`} disabled={uploading}
      className="w-full text-xs" onChange={async (event) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        setError('');
        setUploading(true);
        try {
          const result = await window.AgentSpaces?.uploadFile?.(file);
          const url = result?.url || result?.httpPath;
          if (!url) throw new Error('上传未返回地址');
          onChange(url);
        } catch (error) {
          setError(error.message || String(error));
        } finally {
          setUploading(false);
        }
      }} />
    {(uploading || error) && <span role="status" className="text-xs">{uploading ? '上传中…' : error}</span>}
  </div>;
}

function OutputHandles({ nodeId, ports }) {
  const updateNodeInternals = useUpdateNodeInternals();
  const signature = JSON.stringify(ports.map((port) => port.id));
  useEffect(() => { updateNodeInternals(nodeId); }, [nodeId, signature, updateNodeInternals]);
  return ports.map(({ id, label, active }, index) => <FloatingHandle
    key={id || 'result'} id={id} title={label} aria-label={label} type="source" position={Position.Right}
    accentColor={active === false ? '#64748b' : '#10b981'} style={{ top: `${(index + 1) * 100 / (ports.length + 1)}%`, right: -18 }}
  />);
}

export function InputSourceNode({ id, data, selected }) {
  const [editing, setEditing] = useState(false);
  const fields = data.inputFields || [];
  const run = data.presetRunState;
  const update = (field, patch) => data.onUpdate?.((prev) => ({
    inputFields: (prev.inputFields || []).map((current) => current.id === field.id && current.type === field.type
      ? { ...current, ...patch } : current),
  }));
  const ports = fields.map((field) => ({ id: fieldHandle(field.id), label: `输出${field.label || '变量'}` }));

  return <NodeShell id={id} nodeType={NODE_TYPES.inputSource} data={data} selected={selected}
    extraHandles={<OutputHandles nodeId={id} ports={ports} />}>
    {data.instructions && <p className="text-xs text-muted-foreground">{data.instructions}</p>}
    {fields.map((field, index) => {
      const label = field.label || `变量 ${index + 1}`;
      const groupImage = inputSourceGroupImage(data, field);
      return <div key={field.id} className="grid gap-1.5 rounded-md border border-border p-2">
        <span className="text-xs font-medium">{label}</span>
        {editing && <>
          <div className="flex gap-1">
            <input aria-label={`${label}名称`} className={`${CONTROL} flex-1`} value={field.label || ''}
              onChange={(event) => update(field, { label: event.target.value })} />
            <TypeSelect value={field.type} label={`${label}类型`} onChange={(type) => update(field, { type, value: '', options: [] })} />
            <button type="button" aria-label={`移除${label}`} className="px-1 text-xs text-destructive"
              onClick={() => {
                data.onUpdate?.((prev) => ({ inputFields: prev.inputFields.filter((item) => item.id !== field.id) }));
                data.onRemoveOutputPorts?.([fieldHandle(field.id)]);
              }}>删除</button>
          </div>
          {field.type === 'select' && <OptionsEditor label={`${label}选项`} options={field.options}
            onChange={(options) => update(field, { options, ...(options.some(({ value }) => value === field.value) ? {} : { value: '' }) })} />}
        </>}
        {groupImage
          ? <FileUpload nodeId={id} max={0} extraItems={[{ src: groupImage, badge: '分组素材' }]} />
          : <VariableValue key={field.type} field={field} label={label} nodeId={id} onChange={(value) => update(field, { value })} />}
      </div>;
    })}
    <div className="flex gap-2">
      <Button type="button" size="sm" variant="outline" onClick={() => {
        const field = { id: genId('input'), label: '新变量', type: 'text', value: '' };
        data.onUpdate?.((prev) => ({ inputFields: [...(prev.inputFields || []), field] }));
        setEditing(true);
      }}>添加变量</Button>
      {fields.length > 0 && <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(!editing)}>
        {editing ? '完成' : '编辑变量'}
      </Button>}
    </div>
    {data.onRunPreset && <div data-fixed-footer className="grid gap-1.5">
      <div className="flex gap-2">
        <Button type="button" size="sm" className="flex-1" disabled={data.presetRunning}
          onClick={() => data.onRunPreset(false)}>
          {run?.running ? '运行中…' : data.walkCheckpoint ? '继续运行' : '运行'}
        </Button>
        {data.walkCheckpoint && !data.presetRunning && <Button type="button" size="sm" variant="outline"
          onClick={() => data.onRunPreset(true)}>重新开始</Button>}
      </div>
      {run?.error ? <p role="alert" className="text-xs text-destructive">{run.error}</p>
        : run?.stage && <p role="status" className="text-xs text-muted-foreground">{run.stage}</p>}
    </div>}
  </NodeShell>;
}

export function SelectorNode({ id, data, selected }) {
  const [editing, setEditing] = useState(false);
  const field = data.selectorField || { type: 'text' };
  const result = data.selectorResult;
  const branches = field.type === 'text' || field.type === 'select';
  const options = branches ? (field.options || []) : [];
  const activeBranch = result?.text ? selectorBranch(field, result.text) : null;
  const update = (patch) => data.onUpdate?.((prev) => prev.selectorField?.type && prev.selectorField.type !== field.type
    ? {} : { selectorField: { ...field, ...prev.selectorField, ...patch } });
  const ports = [{ label: '选择结果' }, ...options.map(({ label, value }) => ({
    id: branchHandle(value), label, active: activeBranch === branchHandle(value),
  }))];
  if (options.length) ports.push({ id: OTHERWISE_OUTPUT, label: '其他', active: activeBranch === OTHERWISE_OUTPUT });
  const removeUnusedBranches = (next) => {
    const removed = options.filter(({ value }) => !next.some((option) => option.value === value))
      .map(({ value }) => branchHandle(value));
    if (options.length && !next.length) removed.push(OTHERWISE_OUTPUT);
    if (removed.length) data.onRemoveOutputPorts?.(removed);
  };

  return <NodeShell id={id} nodeType={NODE_TYPES.selector} data={data} selected={selected} targetHandle extraHandles={<>
    <FloatingHandle id={PREFERRED_INPUT} type="target" position={Position.Left} title="优先输入" aria-label="优先输入"
      accentColor="#3b82f6" style={{ top: '25%', left: -18 }} />
    <OutputHandles nodeId={id} ports={ports} />
  </>}>
    <div className="flex items-center justify-between gap-2 text-xs">
      <span>{field.label || '用户输入'}</span>
      <button type="button" className="text-muted-foreground" onClick={() => setEditing(!editing)}>{editing ? '完成' : '设置'}</button>
    </div>
    {editing && <>
      <TypeSelect label="选择器类型" value={field.type} onChange={(type) => {
        update({ type, value: '', options: [] });
        removeUnusedBranches([]);
      }} />
      {branches && <OptionsEditor label="匹配分支" options={options}
        onChange={(next) => {
          update({ options: next, ...(field.type === 'select' && !next.some(({ value }) => value === field.value) ? { value: '' } : {}) });
          removeUnusedBranches(next);
        }} />}
    </>}
    <VariableValue key={field.type} field={field} label={field.label || '用户输入'} nodeId={id} onChange={(value) => update({ value })} />
    <p className="text-xs text-muted-foreground">{result?.origin ? `当前使用${result.origin}` : '等待输入。上方左侧端口接优先输入，其余输入端口接备份。'}</p>
    {options.length > 0 && <p className="text-xs text-muted-foreground">当前分支：{
      options.find(({ value }) => branchHandle(value) === activeBranch)?.label || (activeBranch ? '其他' : '—')
    }</p>}
  </NodeShell>;
}
