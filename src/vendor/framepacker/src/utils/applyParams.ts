import {
  FrameEditParams,
  FrameItem,
  WorkspaceAsset,
} from '../types/FrameStudio';
import {
  applyEditsToFrameItem,
  extractFramesFromVideoUrl,
  loadImageFromUrl,
  revokeFrameUrls,
} from './mediaEngine';
import { clampRange } from './timecode';
import type { VideoFrameExtractor } from './extractVideoFrames';

/** 参数项：把源素材的哪些参数覆盖到目标素材。 */
export interface ApplyParamFields {
  timeRange: boolean;
  fps: boolean;
  frameSelection: boolean;
  editParams: boolean;
}

export const APPLY_PARAM_FIELD_LABELS: { key: keyof ApplyParamFields; label: string }[] = [
  { key: 'timeRange', label: '时间范围' },
  { key: 'fps', label: '帧率' },
  { key: 'frameSelection', label: '选中帧数' },
  { key: 'editParams', label: '帧编辑参数' },
];

export interface AssetEditParamsSource {
  frameIndex: number;
  params: FrameEditParams;
  /** 源帧上的橡皮擦蒙版（dataURL）；覆盖语义下随编辑参数一起应用到目标帧。 */
  brushMaskUrl: string | null;
  maskWidth: number;
  maskHeight: number;
}

/** 取素材第一个带编辑参数的帧，作为「帧编辑参数」的代表值（含橡皮擦蒙版）。 */
export function getAssetEditParams(asset: WorkspaceAsset): AssetEditParamsSource | null {
  const frameIndex = asset.frames.findIndex((f) => f.editParams);
  if (frameIndex < 0) return null;
  const frame = asset.frames[frameIndex];
  const params = frame.editParams!;
  return {
    frameIndex,
    params: { ...params, curvePoints: params.curvePoints.map((p) => ({ ...p })) },
    brushMaskUrl: frame.editBrushMaskUrl ?? null,
    maskWidth: frame.width,
    maskHeight: frame.height,
  };
}

/** 还原单帧为原始画面（撤销编辑参数与橡皮擦蒙版）。 */
export function revertFrameToOriginal(frame: FrameItem): FrameItem {
  if (frame.editedUrl) URL.revokeObjectURL(frame.editedUrl);
  if (frame.editedThumbUrl) URL.revokeObjectURL(frame.editedThumbUrl);
  return {
    ...frame,
    editedBlob: null,
    editedUrl: null,
    editedThumbUrl: null,
    editParams: undefined,
    editBrushMaskUrl: null,
  };
}

/** 把 dataURL 形式的橡皮擦蒙版还原为画布（渲染时会按目标帧尺寸缩放）。 */
async function loadBrushMaskCanvas(
  url: string,
  width: number,
  height: number
): Promise<HTMLCanvasElement | null> {
  try {
    const img = await loadImageFromUrl(url);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, width);
    canvas.height = Math.max(1, height);
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  } catch {
    return null;
  }
}

/**
 * 把 source 素材的所选参数应用到 target 素材，返回更新后的 target。
 * - 帧率：同步覆盖 target.fps 与 target.exportConfig.fps。
 * - 时间范围：仅视频素材（target.source 存在）生效，按目标时长钳制；
 *   源为 null（完整时长）时目标也置为 null。
 * - 选中帧数：未提取的视频按源素材的总帧数在目标时间范围内均匀抽帧。
 * - 帧编辑参数：仅处理目标选中帧，选帧同步时使用同步后的选中范围。
 */
export async function applyParamsToAsset(
  target: WorkspaceAsset,
  source: WorkspaceAsset,
  fields: ApplyParamFields,
  extractFrames: VideoFrameExtractor = (video, ...options) => extractFramesFromVideoUrl(video.url, ...options)
): Promise<WorkspaceAsset> {
  let next: WorkspaceAsset = target;

  if (fields.fps) {
    next = {
      ...next,
      fps: source.fps,
      exportConfig: { ...next.exportConfig, fps: source.fps },
    };
  }

  if (fields.timeRange && target.source) {
    const range = source.extractRange ?? null;
    next = {
      ...next,
      extractRange: range
        ? clampRange(range.start, range.end, target.source.duration)
        : null,
    };
  }

  const sourceEdit = fields.editParams ? getAssetEditParams(source) : null;
  const frameCount = fields.frameSelection && source.frames.length > 0
    ? source.frames.length
    : undefined;

  if (next.frames.length === 0 && next.source?.url && (frameCount !== undefined || sourceEdit)) {
    const range = next.extractRange ?? { start: 0, end: next.source.duration };
    const result = await extractFrames(
      next.source,
      range.start,
      range.end,
      next.fps,
      new AbortController().signal,
      () => {},
      frameCount
    );
    next = {
      ...next,
      frames: result.frames,
      extractStats: result.stats,
      stage: 'organize',
      thumbUrl: result.frames[0]?.originalThumbUrl ?? next.thumbUrl,
    };
  }

  if (!fields.editParams) return next;

  const syncSelection = fields.frameSelection && next.frames.length === source.frames.length;
  const shouldEdit = (frame: FrameItem, index: number) =>
    (syncSelection ? source.frames[index].selected : frame.selected)
    && Boolean(sourceEdit || frame.editedBlob || frame.editParams);
  if (!next.frames.some(shouldEdit)) return next;

  const sourceMask = sourceEdit?.brushMaskUrl
    ? await loadBrushMaskCanvas(sourceEdit.brushMaskUrl, sourceEdit.maskWidth, sourceEdit.maskHeight)
    : null;
  const frames = next.frames.slice();
  for (const [index, frame] of next.frames.entries()) {
    if (shouldEdit(frame, index)) {
      frames[index] = sourceEdit
        ? await applyEditsToFrameItem(frame, sourceEdit.params, next.globalLayer, sourceMask)
        : revertFrameToOriginal(frame);
    }
  }

  return { ...next, frames };
}

/**
 * 后台应用完成后把处理结果合并回「当前」素材（对话框已关闭，用户可能
 * 在处理期间继续操作了素材列表 / 帧网格）：
 * - 只写回本次实际应用的字段，未勾选的字段保留当前值。
 * - 帧按 uid 合并：目标应用期间被删除的帧不再写回；用户新增/未涉及的
 *   帧保留当前值；被应用到的帧以处理结果为准（应用即覆盖）。
 * - 目标原本没有帧而处理产生了帧（视频后台自动提取）→ 整体写回帧与
 *   提取统计，避免 uid 对不上而丢帧。
 * - 选中帧按处理开始时的顺序匹配，再按 uid 写回，确保勾选与处理范围一致。
 */
export function mergeAppliedAsset(
  target: WorkspaceAsset,
  current: WorkspaceAsset,
  applied: WorkspaceAsset,
  source: WorkspaceAsset,
  fields: ApplyParamFields
): WorkspaceAsset {
  let next: WorkspaceAsset = current;

  if (fields.fps) {
    next = {
      ...next,
      fps: applied.fps,
      exportConfig: { ...next.exportConfig, fps: applied.exportConfig.fps },
    };
  }

  if (fields.timeRange) {
    next = { ...next, extractRange: applied.extractRange };
  }

  if (target.frames.length === 0 && applied.frames.length > 0) {
    if (current.frames.length === 0 && current.source === target.source) {
      next = {
        ...next,
        frames: applied.frames,
        extractStats: applied.extractStats,
        stage: applied.stage,
        thumbUrl: applied.frames[0].editedThumbUrl ?? applied.thumbUrl ?? next.thumbUrl,
      };
    } else {
      revokeFrameUrls(applied.frames);
    }
  } else if (fields.editParams && applied.frames !== target.frames) {
    const appliedFrameById = new Map(applied.frames
      .filter((frame, index) => frame !== target.frames[index])
      .map((frame) => [frame.uid, frame]));
    const frames = next.frames.map((frame) => {
      const appliedFrame = appliedFrameById.get(frame.uid);
      return appliedFrame ? { ...appliedFrame, selected: frame.selected } : frame;
    });
    next = {
      ...next,
      thumbUrl: frames[0]?.editedThumbUrl ?? frames[0]?.originalThumbUrl ?? next.thumbUrl,
      frames,
    };
  }

  if (fields.frameSelection && applied.frames.length > 0 && applied.frames.length === source.frames.length
    && (target.frames.length > 0 || next.frames === applied.frames)) {
    const selections = new Map(applied.frames.map((frame, index) => [frame.uid, source.frames[index].selected]));
    next = {
      ...next,
      frames: next.frames.map((frame) => {
        const selected = selections.get(frame.uid);
        return selected === undefined || selected === frame.selected ? frame : { ...frame, selected };
      }),
    };
  }

  return next;
}
