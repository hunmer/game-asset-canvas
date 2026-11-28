import { useCallback, useState } from 'react';
import { Sparkles } from '@flow-spaces/ui';
import NodeShell from './NodeShell';
import LocalProgramSetup from '../LocalProgramSetup';
import TesseraStudioDialog from '../TesseraStudioDialog';
import { NODE_TYPES } from '../../utils/constants';
import { dedupeUrls } from '../../utils/workflow';

/**
 * 像素工作室节点（Tessera Pixel Studio，类型键 pixelAtlasSearch 沿用历史名以兼容旧画布）。
 *
 * 上游为 Hugging Face Space thejagstudio/tessera-pixel-studio（CC BY-NC 4.0），克隆于
 * vendor/tessera-pixel-studio。节点本体不带搜索/生成表单（vendor 铁律：复用上游 UI）：
 *   - LocalProgramSetup 负责安装：Python 环境 + 90MB Tessera 模型 + 600MB CLIP 文本编码器
 *     （services/tessera-studio.js，host/prepare.py）；
 *   - 底部【打开像素工作室】按钮弹 TesseraStudioDialog：iframe 加载本地 Gradio 服务器的
 *     完整工作室（文生像素 / inpaint / 像素编辑器 / Explore 画廊）；
 *   - 工作室内任意下载入口经 ui/studio.js 的 host bridge（tessera: 协议）把 PNG Blob
 *     postMessage 回父页，uploadFile 后追加写入 data.output.images（按 URL 去重），
 *     供下游连线消费。
 */
export default function TesseraStudioNode({ id, data, selected }) {
  const onUpdate = data?.onUpdate;
  const outputImages = Array.isArray(data?.output?.images) ? data.output.images : [];
  const [setupState, setSetupState] = useState({ status: 'checking' });
  const ready = setupState.status === 'ready';
  const [editorOpen, setEditorOpen] = useState(false);

  const openEditor = useCallback(() => {
    if (!ready) return;
    setEditorOpen(true);
  }, [ready]);

  // 工作室导出：追加 + 按 URL 去重（同一张图重复导出不堆积）
  const handleSave = useCallback((urls) => {
    if (!Array.isArray(urls) || !urls.length) return;
    onUpdate?.({
      status: 'done',
      output: { images: dedupeUrls([...outputImages, ...urls]) },
      error: undefined,
    });
  }, [onUpdate, outputImages]);

  const toolbarActions = [{
    label: '打开工作室',
    icon: <Sparkles className="h-3.5 w-3.5" />,
    title: ready ? '打开 Tessera 像素工作室' : '完成安装后可打开',
    onClick: openEditor,
    disabled: !ready,
  }];

  return (
    <NodeShell id={id} nodeType={NODE_TYPES.pixelAtlasSearch} data={data} selected={selected} sourceHandle toolbarActions={toolbarActions}>
      <div className="nodrag nopan nowheel space-y-3 text-xs">
        <LocalProgramSetup
          statusService="tessera_studio_status" installService="tessera_studio_install"
          title="像素工作室" readyLabel="Tessera 本地环境已就绪"
          installLabel="安装环境与模型" directoryPlaceholder="例如 D:/TesseraStudio"
          description="选择服务器本机的安装目录。首次将复制程序、安装 PyTorch/Gradio 独立环境（约 700MB），并下载 90MB Tessera 模型与 600MB CLIP 文本编码器（磁盘共约 3GB），完成后可离线生成；所有像素工作室节点共用此安装。"
          onStatusChange={setSetupState}
        />

        {data?.error && (
          <p className="rounded-md bg-red-500/10 px-2 py-1 text-xs text-red-500">{data.error}</p>
        )}

        {outputImages.length > 0 && (
          <div className="space-y-1">
            <p className="text-[10px] text-muted-foreground">产出预览（{outputImages.length} 张）</p>
            <div className="grid grid-cols-4 gap-1">
              {outputImages.slice(-8).map((url, index) => (
                <img
                  key={`${index}-${url.slice(-24)}`}
                  src={url}
                  alt={`产出 ${index + 1}`}
                  className="h-11 w-11 rounded border border-border bg-muted object-contain"
                  style={{ imageRendering: 'pixelated' }}
                  loading="lazy"
                />
              ))}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={openEditor}
          disabled={!ready}
          className="w-full rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          👾 打开像素工作室
        </button>
        {!ready && (
          <p className="text-[10px] text-muted-foreground">完成上方安装后即可打开；首次启动加载模型约 30-90 秒。</p>
        )}
      </div>

      <TesseraStudioDialog
        open={editorOpen}
        onSave={handleSave}
        onClose={() => setEditorOpen(false)}
      />
    </NodeShell>
  );
}
