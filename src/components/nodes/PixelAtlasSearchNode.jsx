import { useState } from 'react';
import { Search } from '@flow-spaces/ui';
import NodeShell from './NodeShell.jsx';
import LocalProgramSetup from '../LocalProgramSetup.jsx';
import PixelAtlasLibraryDialog from '../PixelAtlasLibraryDialog.jsx';
import { NODE_TYPES } from '../../utils/constants.js';
import { dedupeUrls } from '../../utils/workflow.js';

export default function PixelAtlasSearchNode({ id, data, selected }) {
  const [setup, setSetup] = useState({ status: 'checking' });
  const [libraryOpen, setLibraryOpen] = useState(false);
  const outputImages = data?.output?.images || [];
  const ready = setup.status === 'ready';

  const openLibrary = () => setLibraryOpen(true);

  const handleSave = (urls) => {
    if (!urls?.length) return;
    const images = dedupeUrls([...outputImages, ...urls]);
    data.onUpdate?.({ status: 'done', output: { images }, error: undefined });
  };

  return (
    <NodeShell
      id={id}
      nodeType={NODE_TYPES.pixelIconSearch}
      data={data}
      selected={selected}
      sourceHandle
      toolbarActions={[
        { label: '打开图标库', icon: <Search className="h-3.5 w-3.5" />, title: '打开图标库对话框', onClick: openLibrary, disabled: !ready },
      ]}
    >
      <div className="flex flex-col gap-2">
        <LocalProgramSetup
          statusService="pixel_atlas_status"
          installService="pixel_atlas_install"
          title="像素图标搜索"
          description="首次使用需指定安装目录并下载约 60MB 的本地图标数据集（140 万张 16×16 像素精灵）。"
          directoryPlaceholder="例如 D:/pixelAtlas"
          readyLabel="本地图标数据已就绪"
          installLabel="安装并下载数据集"
          onStatusChange={setSetup}
        />
        {data.error ? (
          <p role="alert" className="whitespace-pre-wrap rounded-md bg-red-500/10 px-2 py-1.5 text-xs text-red-500">{data.error}</p>
        ) : null}
        {outputImages.length > 0 ? (
          <div className="space-y-1">
            <p className="text-[11px] text-muted-foreground">产出预览（{outputImages.length}）</p>
            <div className="grid grid-cols-4 gap-1">
              {outputImages.slice(-8).map((url) => (
                <img key={url} src={url} alt="像素图标" className="h-11 w-11 rounded border border-border object-contain" style={{ imageRendering: 'pixelated' }} />
              ))}
            </div>
          </div>
        ) : null}
        <button
          type="button"
          onClick={openLibrary}
          disabled={!ready}
          className="w-full rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          🔎 打开图标库
        </button>
        <p className="text-[11px] text-muted-foreground">按 A–Z 分类或关键词搜索 140 万像素图标，多选导出到输出。</p>
      </div>
      <PixelAtlasLibraryDialog open={libraryOpen} onSave={handleSave} onClose={() => setLibraryOpen(false)} />
    </NodeShell>
  );
}
