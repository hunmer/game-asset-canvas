import { useCallback } from 'react';
import { NODE_TYPES, NODE_META, IMAGE_TAGS } from '../utils/constants';
import { DEFAULT_SIZE, dedupeTags, initialData } from '../utils/canvas-constants';
import { findFreePositions } from '../utils/layout';
import { genId } from '../utils/canvas-id';
import { getImageDisplayNodeSize, loadImageDimensions } from '../utils/image-display-size';

const DEFAULT_NODE_W = 280;
const DEFAULT_NODE_H = 220;

// 取节点的包围盒（position + width/height），用于布局避让
const nodeBox = (n, fallbackW, fallbackH) => ({
  x: n.position?.x ?? 0,
  y: n.position?.y ?? 0,
  width: n.width || n.measured?.width || fallbackW,
  height: n.height || n.measured?.height || fallbackH,
});

// 源节点右侧锚点（第一个新块的左上角候选位置）
const rightAnchorOf = (sourceNode, gap) => {
  const box = nodeBox(sourceNode, DEFAULT_NODE_W, DEFAULT_NODE_H);
  return { x: box.x + box.width + gap, y: box.y };
};

/**
 * 在给定 nodes 快照上为一组图片计算位置并构造新节点（不调用 setNodes）。
 * 位置用 findFreePositions 避让已有节点，保证互不重叠；
 * 但若显式给定 position（右键菜单「导入」的落点），则以它为首图左上角直接铺网格、不避让——与右键建节点/拖拽落点语义一致。
 *
 * @param {Array} prevNodes   当前画布已有节点（避让参考 + 追加基准）
 * @param {string[]} urls     图片 url
 * @param {object} opts
 *   - position:   指定落点 {x, y}（画布坐标，首图左上角）；给定时不避让已有节点
 *   - sourceNode: 来源节点（决定右侧锚点；缺省用画布左上角）
 *   - source:     来源标记
 *   - tags:       标签数组
 *   - titles:     与 urls 等长的标题数组（导入/拖入时为文件名，节点上方名称徽标展示）；缺省不写
 * @returns {{ additions: Array, positions: Array }} 新节点数组 + 对应位置
 */
function buildImageNodes(prevNodes, urls, opts) {
  if (!urls?.length) return { additions: [], positions: [] };
  const fallbackSize = DEFAULT_SIZE[NODE_TYPES.imageDisplay];
  const meta = NODE_META[NODE_TYPES.imageDisplay];
  const source = opts.source || 'queue';
  const tags = dedupeTags(opts.tags);
  const titles = Array.isArray(opts.titles) ? opts.titles : null;
  const dimensions = opts.dimensions || [];
  const sizes = urls.map((_, i) => {
    const value = dimensions[i];
    return value ? getImageDisplayNodeSize(value.width, value.height) : fallbackSize;
  });
  const cellW = Math.max(...sizes.map((size) => size.w));
  const cellH = Math.max(...sizes.map((size) => size.h));
  const gap = 40;
  const anchor = opts.position
    ? opts.position
    : opts.sourceNode
      ? rightAnchorOf(opts.sourceNode, gap)
      : { x: 420, y: 120 };
  // 指定落点时不避让：obstacles 传空数组即纯网格，首图左上角正好落在 position 上。
  const obstacles = opts.position ? [] : prevNodes;
  const positions = findFreePositions(
    anchor, cellW, cellH, urls.length, obstacles,
    { gap, direction: 'right', cols: Math.min(3, Math.max(1, urls.length)) },
  );
  const additions = urls.map((url, i) => {
    const size = sizes[i];
    return {
      id: genId(NODE_TYPES.imageDisplay),
      type: NODE_TYPES.imageDisplay,
      position: positions[i],
      width: size.w, height: size.h,
      style: { width: size.w, height: size.h },
      data: {
        ...initialData(NODE_TYPES.imageDisplay),
        images: [url],
        resources: [opts.resources?.[i] || { url, thumb: url }],
        source,
        tags,
        label: meta.label,
        ...(titles?.[i] ? { title: titles[i] } : {}),
        ...(dimensions[i] ? { imageSize: dimensions[i] } : {}),
        ...(opts.autoSize === false ? { autoSize: false } : {}),
      },
    };
  });
  return { additions, positions };
}

/**
 * 视频版 buildImageNodes：构造 videoDisplay 节点（对称逻辑，data.videos 字段）。
 * opts.position：右键菜单「导入」的落点（首视频左上角），给定时不避让已有节点。
 */
function buildVideoNodes(prevNodes, urls, opts) {
  if (!urls?.length) return { additions: [], positions: [] };
  const size = DEFAULT_SIZE[NODE_TYPES.videoDisplay];
  const meta = NODE_META[NODE_TYPES.videoDisplay];
  const source = opts.source || 'queue';
  const tags = dedupeTags(opts.tags);
  const titles = Array.isArray(opts.titles) ? opts.titles : null;
  const gap = 40;
  const anchor = opts.position
    ? opts.position
    : opts.sourceNode
      ? rightAnchorOf(opts.sourceNode, gap)
      : { x: 420, y: 120 };
  // 指定落点时不避让：与 buildImageNodes 右键导入语义一致。
  const obstacles = opts.position ? [] : prevNodes;
  const positions = findFreePositions(
    anchor, size.w, size.h, urls.length, obstacles,
    { gap, direction: 'right', cols: Math.min(3, Math.max(1, urls.length)) },
  );
  const additions = urls.map((url, i) => ({
    id: genId(NODE_TYPES.videoDisplay),
    type: NODE_TYPES.videoDisplay,
    position: positions[i],
    width: size.w, height: size.h,
    style: { width: size.w, height: size.h },
    data: {
      ...initialData(NODE_TYPES.videoDisplay),
      videos: [url],
      source,
      tags,
      label: meta.label,
      ...(titles?.[i] ? { title: titles[i] } : {}),
    },
  }));
  return { additions, positions };
}

function buildAudioNodes(prevNodes, urls, opts) {
  if (!urls?.length) return { additions: [], positions: [] };
  const size = DEFAULT_SIZE[NODE_TYPES.audioDisplay];
  const gap = 40;
  const anchor = opts.sourceNode ? rightAnchorOf(opts.sourceNode, gap) : { x: 420, y: 120 };
  const positions = findFreePositions(anchor, size.w, size.h, urls.length, prevNodes, {
    gap, direction: 'right', cols: Math.min(3, Math.max(1, urls.length)),
  });
  // opts.titles: 与 urls 等长的标题数组（如人声分离的「人声/伴奏」），写入 data.title；缺省不写
  const titles = Array.isArray(opts.titles) ? opts.titles : null;
  const additions = urls.map((url, index) => ({
    id: genId(NODE_TYPES.audioDisplay),
    type: NODE_TYPES.audioDisplay,
    position: positions[index],
    width: size.w, height: size.h,
    style: { width: size.w, height: size.h },
    data: {
      ...initialData(NODE_TYPES.audioDisplay),
      audios: [url],
      source: opts.source || 'queue',
      tags: dedupeTags(opts.tags),
      label: NODE_META[NODE_TYPES.audioDisplay].label,
      ...(titles?.[index] ? { title: titles[index] } : {}),
    },
  }));
  return { additions, positions };
}

/**
 * 文本版 buildImageNodes：构造 text 节点（「导入」的 txt/md 文件内容展示）。
 * 正文进 data.output.text（可连线传递），文件名进 data.title（节点上方名称徽标）。
 * texts 为 { content, title? } 数组；position 语义与 buildImageNodes 一致（给定时不避让）。
 */
function buildTextNodes(prevNodes, texts, opts) {
  if (!texts?.length) return { additions: [], positions: [] };
  const size = DEFAULT_SIZE[NODE_TYPES.text];
  const meta = NODE_META[NODE_TYPES.text];
  const gap = 40;
  const anchor = opts.position
    ? opts.position
    : { x: 420, y: 120 };
  // 指定落点时不避让：与 buildImageNodes 右键导入语义一致。
  const obstacles = opts.position ? [] : prevNodes;
  const positions = findFreePositions(
    anchor, size.w, size.h, texts.length, obstacles,
    { gap, direction: 'right', cols: Math.min(3, Math.max(1, texts.length)) },
  );
  const additions = texts.map((text, i) => ({
    id: genId(NODE_TYPES.text),
    type: NODE_TYPES.text,
    position: positions[i],
    width: size.w, height: size.h,
    style: { width: size.w, height: size.h },
    data: {
      ...initialData(NODE_TYPES.text),
      output: { text: typeof text?.content === 'string' ? text.content : '' },
      source: opts.source || 'import',
      tags: dedupeTags(opts.tags),
      label: meta.label,
      ...(text?.title ? { title: text.title } : {}),
    },
  }));
  return { additions, positions };
}

/**
 * 图片节点批量产出相关操作。
 * 从 Canvas.jsx 抽出（原 B7）。被 useExecutionQueue.onComplete（队列完成建图）
 * 和生成记录「用作输入」复用，故单独成 hook。
 *
 * 新增节点位置：在 sourceNode 右侧用 findFreePositions 找不重叠的空位（通用避让函数）。
 * 无 sourceNode 时退化为画布左上角网格排列。
 *
 * @param {object} deps
 * @param {Function} deps.setNodes
 * @param {Function} deps.setGroups
 * @returns {{ addImageNodesFromUrls, handleExportImages, addImageNodesGrouped }}
 */
export default function useImageOutputs({ setNodes, setGroups, onPendingChange }) {
  // 队列任务完成后：每张图生成一个独立的图片展示节点（不分组）。
  // 有 sourceNode 时排在它右侧（避让已有节点），否则退化为画布左上角网格。
  // opts.sourceNode / opts.tags / opts.source
  const addImageNodesFromUrls = useCallback((urls, opts = {}) => {
    if (!urls?.length) return [];
    const nodeIds = urls.map(() => genId(NODE_TYPES.imageDisplay));
    onPendingChange?.(1);
    Promise.all(urls.map(loadImageDimensions)).then((dimensions) => {
      setNodes((prev) => {
        const { additions } = buildImageNodes(prev, urls, { ...opts, dimensions });
        additions.forEach((node, i) => { node.id = nodeIds[i]; });
        return [...prev, ...additions];
      });
      setTimeout(() => opts.onAdded?.(nodeIds), 0);
    }).finally(() => onPendingChange?.(-1));
    return nodeIds;
  }, [setNodes, onPendingChange]);

  // 批量加入图片节点并归组（一条 WorkflowGroup）。位置用 findFreePositions 避让。
  // 返回新建子节点 id 数组（供调用方做后续关联）。
  // opts: sourceNode / source / tags / groupName
  const addImageNodesGrouped = useCallback((urls, opts = {}) => {
    if (!urls?.length) return [];
    const childIds = urls.map(() => genId(NODE_TYPES.imageDisplay));
    onPendingChange?.(1);
    Promise.all(urls.map(loadImageDimensions)).then((dimensions) => {
      setNodes((prev) => {
        // 分组节点创建时已按图片比例定好尺寸，禁止渲染后再次改变间距。
        const { additions } = buildImageNodes(prev, urls, { ...opts, dimensions, autoSize: false });
        additions.forEach((node, i) => { node.id = childIds[i]; });
        return [...prev, ...additions];
      });
      setTimeout(() => opts.onAdded?.(childIds), 0);
    }).finally(() => onPendingChange?.(-1));
    const srcLabel = opts.sourceNode ? (NODE_META[opts.sourceNode.type]?.label || '导出') : '导出';
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const groupName = opts.groupName || `${srcLabel} ${hh}:${mm}`;
    setGroups((prev) => [...prev, {
      id: genId('group'),
      name: groupName,
      childNodeIds: childIds,
      childGroupIds: [],
      locked: false,
      disabled: false,
      savedNodeStates: {},
    }]);
    return childIds;
  }, [setNodes, setGroups, onPendingChange]);

  // —— 导出图片 ——
  // opts.groupName: 有值（含空字符串→走默认名）则创建分组；undefined 表示不分组（独立节点）。
  // 这样把「是否分组」的决定权交给调用方（Canvas 里经 GroupConfirmDialog 确认后再传）。
  // 单图强制不分组（原行为）。
  const handleExportImages = useCallback((sourceNode, imgs, opts = {}) => {
    if (!imgs?.length) return [];
    const tags = dedupeTags([IMAGE_TAGS.export]);
    const baseOpts = { sourceNode, tags, source: 'export', onAdded: opts.onAdded };
    // 单图：保持原行为，直接加一个独立图片节点（不分组）
    if (imgs.length === 1) {
      return addImageNodesFromUrls(imgs, baseOpts);
    }
    // 多图：由 opts.groupName 决定是否分组
    if (opts.groupName !== undefined) {
      return addImageNodesGrouped(imgs, { ...baseOpts, groupName: opts.groupName });
    }
    return addImageNodesFromUrls(imgs, baseOpts);
  }, [addImageNodesFromUrls, addImageNodesGrouped]);

  return { addImageNodesFromUrls, addImageNodesGrouped, handleExportImages };
}

/**
 * 视频节点批量产出相关操作（对称 useImageOutputs）。
 *
 * @param {object} deps
 * @param {Function} deps.setNodes
 * @returns {{ addVideoNodesFromUrls, handleExportVideos }}
 */
export function useVideoOutputs({ setNodes }) {
  const addVideoNodesFromUrls = useCallback((urls, opts = {}) => {
    if (!urls?.length) return [];
    const nodeIds = urls.map(() => genId(NODE_TYPES.videoDisplay));
    setNodes((prev) => {
      const { additions } = buildVideoNodes(prev, urls, opts);
      additions.forEach((node, index) => { node.id = nodeIds[index]; });
      return [...prev, ...additions];
    });
    setTimeout(() => opts.onAdded?.(nodeIds), 0);
    return nodeIds;
  }, [setNodes]);

  // 导出视频到画布：单视频独立节点，多视频也独立节点（视频一般不分组成 WorkflowGroup）
  const handleExportVideos = useCallback((sourceNode, vids, opts = {}) => {
    if (!vids?.length) return;
    const tags = dedupeTags([IMAGE_TAGS.export]);
    addVideoNodesFromUrls(vids, { sourceNode, tags, source: 'export' });
  }, [addVideoNodesFromUrls]);

  return { addVideoNodesFromUrls, handleExportVideos };
}

export function useAudioOutputs({ setNodes }) {
  const addAudioNodesFromUrls = useCallback((urls, opts = {}) => {
    if (!urls?.length) return [];
    const nodeIds = urls.map(() => genId(NODE_TYPES.audioDisplay));
    setNodes((prev) => {
      const { additions } = buildAudioNodes(prev, urls, opts);
      additions.forEach((node, index) => { node.id = nodeIds[index]; });
      return [...prev, ...additions];
    });
    setTimeout(() => opts.onAdded?.(nodeIds), 0);
    return nodeIds;
  }, [setNodes]);

  return { addAudioNodesFromUrls };
}

/**
 * 「导入」混合批次落画布：图片/视频/文本节点一次 setNodes 建齐
 * （Canvas.handleImportFiles 上传/读取完成后调用）。
 *
 * 布局按 图片 → 视频 → 文本 分块：
 * - 给定 position（右键菜单落点）：首块左上角对齐 position、不避让已有节点，
 *   后续块沿 y 轴链式下移（上一块底边 + 40，间距与网格 gap 一致）；
 * - 缺省（工具栏入口）：统一锚点 {x:420, y:120}，后续块把已新增节点并入障碍互相避让。
 *
 * @param {object} deps
 * @param {Function} deps.setNodes
 * @param {Function} [deps.onPendingChange] 画布忙碌态计数（图片尺寸探测期间）
 * @returns {{ addNodesFromImportFiles: Function }}
 */
export function useImportNodes({ setNodes, onPendingChange }) {
  // batch: { images: {url, title?}[], videos: {url, title?}[], texts: {content, title?}[] }
  // opts: source / tags / position（右键落点）；返回新建节点 id 数组（图片→视频→文本顺序）。
  const addNodesFromImportFiles = useCallback(async (batch, opts = {}) => {
    const imageItems = (batch?.images || []).filter((item) => item?.url);
    const videoItems = (batch?.videos || []).filter((item) => item?.url);
    const textItems = (batch?.texts || []).filter((item) => item && typeof item.content === 'string');
    if (!imageItems.length && !videoItems.length && !textItems.length) return [];
    onPendingChange?.(1);
    try {
      // 图片节点按真实宽高定尺寸（与 addImageNodesFromUrls 一致）；视频/文本用类型默认尺寸。
      const dimensions = await Promise.all(imageItems.map((item) => loadImageDimensions(item.url)));
      const imageIds = imageItems.map(() => genId(NODE_TYPES.imageDisplay));
      const videoIds = videoItems.map(() => genId(NODE_TYPES.videoDisplay));
      const textIds = textItems.map(() => genId(NODE_TYPES.text));
      setNodes((prev) => {
        const additions = [];
        let obstacles = opts.position ? [] : prev;
        let anchor = opts.position ? { ...opts.position } : { x: 420, y: 120 };
        const appendBlock = (block, ids) => {
          if (!block.additions.length) return;
          block.additions.forEach((node, i) => { node.id = ids[i]; });
          additions.push(...block.additions);
          if (opts.position) {
            // 右键落点：块间沿 y 链式下移（块底 + 间距），不避让已有节点
            const bottom = Math.max(...block.additions.map((node) => node.position.y + node.height));
            anchor = { x: anchor.x, y: bottom + 40 };
          } else {
            // 默认锚点：后续块把已新增节点并入障碍，互相避让
            obstacles = [...obstacles, ...block.additions];
          }
        };
        if (imageItems.length) {
          appendBlock(buildImageNodes(obstacles, imageItems.map((item) => item.url), {
            ...opts, dimensions, titles: imageItems.map((item) => item.title),
            position: opts.position ? anchor : undefined,
          }), imageIds);
        }
        if (videoItems.length) {
          appendBlock(buildVideoNodes(obstacles, videoItems.map((item) => item.url), {
            ...opts, titles: videoItems.map((item) => item.title),
            position: opts.position ? anchor : undefined,
          }), videoIds);
        }
        if (textItems.length) {
          appendBlock(buildTextNodes(obstacles, textItems, {
            ...opts, position: opts.position ? anchor : undefined,
          }), textIds);
        }
        return [...prev, ...additions];
      });
      return [...imageIds, ...videoIds, ...textIds];
    } finally {
      onPendingChange?.(-1);
    }
  }, [setNodes, onPendingChange]);

  return { addNodesFromImportFiles };
}
