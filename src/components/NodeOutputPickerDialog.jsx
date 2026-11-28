import { useMemo } from 'react';
import { FileText, Film, Images, Volume2 } from '@flow-spaces/ui';
import CanvasNodePickerDialog from './CanvasNodePickerDialog.jsx';
import { NODE_META } from '../utils/constants';

const INPUT_TYPE_ICONS = { image: Images, text: FileText, video: Film, audio: Volume2 };

const INPUT_TYPE_LABELS = { image: '图', text: '文', video: '视', audio: '音' };

function outputSummary(candidate) {
  if (candidate.inputType === 'text') {
    return candidate.textPreview ? `「${candidate.textPreview}」` : '暂无文本产出（可预连）';
  }
  if (!candidate.count) return `暂无${INPUT_TYPE_LABELS[candidate.inputType] || ''}产出（可预连）`;
  return `${candidate.count} 个${INPUT_TYPE_LABELS[candidate.inputType] || ''}产出`;
}

export default function NodeOutputPickerDialog({
  open, candidates = [], connectedIds = [], onConnect, onClose,
}) {
  const items = useMemo(() => {
    const connected = new Set(connectedIds);
    return candidates.map((candidate) => ({
      id: candidate.id,
      title: candidate.title,
      typeLabel: NODE_META[candidate.type]?.label || candidate.type,
      subtitle: outputSummary(candidate),
      thumb: candidate.inputType === 'image' ? candidate.thumb : null,
      icon: INPUT_TYPE_ICONS[candidate.inputType] || Images,
      badge: connected.has(candidate.id) ? '已连接' : '',
      hasOutput: candidate.inputType === 'text' ? Boolean(candidate.textPreview) : candidate.count > 0,
    }));
  }, [candidates, connectedIds]);

  return (
    <CanvasNodePickerDialog
      open={open}
      items={items}
      title="从画布节点选择输入"
      confirmLabel="连接"
      onConfirm={onConnect}
      onClose={onClose}
    />
  );
}
