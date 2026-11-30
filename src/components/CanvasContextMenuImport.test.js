import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { findFreePositions } from '../utils/layout.js';

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const hookSource = read('../hooks/useImportFilesPicker.js');
const menuSource = read('./canvas/CanvasContextMenu.jsx');
const toolbarSource = read('./Toolbar.jsx');
const canvasSource = read('./Canvas.jsx');
const imageOutputsSource = read('../hooks/useImageOutputs.js');
const nodeCrudSource = read('../hooks/useNodeCrud.js');
const fileImportSource = read('../utils/file-import.js');

test('右键菜单与工具栏复用同一个导入文件逻辑（useImportFilesPicker）', () => {
  // hook 自身：隐藏的多选文件 input（图片/视频/文本），选完把文件与落点一起交给 onImportFiles
  assert.match(hookSource, /export default function useImportFilesPicker\(onImportFiles\)/);
  assert.match(hookSource, /if \(importing \|\| !onImportFiles\) return;/);
  assert.match(hookSource, /accept:\s*IMPORT_FILE_ACCEPT/);
  assert.match(hookSource, /multiple:\s*true/);
  assert.match(hookSource, /className:\s*'hidden'/);
  assert.match(hookSource, /await onImportFiles\(files, position\)/);

  for (const [name, source] of [['右键菜单', menuSource], ['工具栏', toolbarSource]]) {
    // hook 是 export default，必须默认导入；写成 import { useImportFilesPicker } 会取到 undefined，运行时报 "is not a function"
    assert.match(source, /import useImportFilesPicker from '/, `${name} 应默认导入 useImportFilesPicker`);
    assert.doesNotMatch(source, /import \{[^}]*useImportFilesPicker[^}]*\} from/, `${name} 不能具名导入默认导出的 useImportFilesPicker`);
    assert.match(source, /useImportFilesPicker\(onImportFiles\)/, `${name} 应通过 hook 接入导入逻辑`);
    assert.match(source, /<input \{\.\.\.importFilesPicker\.inputProps\} \/>/, `${name} 应渲染 hook 提供的隐藏 input`);
    // 直接把 pick 当 onClick 会把 click event 当成 position 传入，必须用箭头函数包装
    assert.doesNotMatch(source, /onClick=\{importFilesPicker\.pick\}/, `${name} 不能把 pick 直接当 onClick`);
  }
  // 工具栏原先内联的那套 input/state 已移除，避免两套导入逻辑并存；旧 image-only 命名不再出现
  assert.doesNotMatch(toolbarSource, /importImagesInputRef|setImportingImages|handleImportImagesPick|useImportImagesPicker|onImportImages/);
});

test('导入文件选择器同时接受图片、视频与文本格式', () => {
  // accept 覆盖：图片 / 视频 / 文本 MIME + 扩展名兜底（多数系统 .md 不上报 MIME）
  assert.match(
    fileImportSource,
    /IMPORT_FILE_ACCEPT = 'image\/\*,video\/\*,text\/plain,text\/markdown,\.txt,\.md,\.markdown'/,
  );
  assert.match(hookSource, /import \{ IMPORT_FILE_ACCEPT \} from '\.\.\/utils\/file-import'/);
});

test('getFileImportKind：视频归类为 video，文本归类为 text', () => {
  assert.match(fileImportSource, /export function getFileImportKind\(file\)/);
  // 用字符串精确比对（正则转义 / 与 \ 易错）：图片/视频按 MIME，文本按 MIME 或扩展名兜底
  assert.ok(fileImportSource.includes("if (/^image\\//i.test(type)) return 'image';"), '图片应按 MIME 归类为 image');
  assert.ok(fileImportSource.includes("if (/^video\\//i.test(type)) return 'video';"), '视频应按 MIME 归类为 video');
  assert.ok(fileImportSource.includes('if (isTextFileType(file)) return \'text\';'), '文本应归类为 text');
  assert.ok(fileImportSource.includes('return null;'), '不支持的类型返回 null');
});

test('Canvas 导入回调按类型分流：图片/视频上传建展示节点，txt/md 读内容建文字节点', () => {
  assert.match(canvasSource, /const handleImportFiles = useCallback\(async \(files, position = null\) =>/);
  assert.match(canvasSource, /getFileImportKind\(file\)/);
  assert.match(canvasSource, /readTextFileContent\(file\)/);
  // 文本本地读取（不上传），文件名作节点标题
  assert.match(canvasSource, /texts\.push\(\{ title: file\.name, content \}\)/);
  // 媒体上传：url 缺失兜底 httpPath（与拖拽上传一致），单 URL 用 normalizeImageUrl 补全 origin
  assert.match(canvasSource, /normalizeImageUrl\(res\?\.url \|\| res\?\.httpPath\)/);
  // 视频/图片分别归入对应数组
  assert.match(canvasSource, /\(kind === 'video' \? videos : images\)\.push\(\{ url, title: file\.name \}\)/);
  // 混合批次一次落画布
  assert.match(
    canvasSource,
    /await addNodesFromImportFiles\(\{ images, videos, texts \}, \{ source: 'import', position: position \|\| undefined \}\)/,
  );
  // 纯文本导入不需要宿主上传能力；有媒体文件时仍要求 uploadFile
  assert.match(canvasSource, /if \(needsUpload && !AS\?\.uploadFile\) \{/);
  assert.match(canvasSource, /'宿主 uploadFile 能力不可用'/);
  assert.match(
    canvasSource,
    /const importFiles = useCallback\(\s*\(files, position = null\) => runCanvasOperation\(\(\) => handleImportFiles\(files, position\)\),/,
  );
  // 不支持的类型计失败（getFileImportKind 返回 null）
  assert.match(canvasSource, /if \(!kind\) \{\s*failed \+= 1;\s*return;/);
});

test('右键菜单「导入」只在空白处菜单出现，并带上右键位置', () => {
  const imageBranchStart = menuSource.indexOf('showImageMenu ? (');
  const importStart = menuSource.indexOf('{!showImageMenu && (');
  const importEnd = menuSource.indexOf('</ContextMenuContent>', importStart);
  assert.ok(imageBranchStart >= 0 && importStart > imageBranchStart && importEnd > importStart, '应有仅空白处菜单显示的导入项');

  const importBlock = menuSource.slice(importStart, importEnd);
  assert.match(importBlock, /<ContextMenuItem/);
  assert.match(importBlock, /importFilesPicker\.pick\(contextMenuPosition\)/);
  assert.match(importBlock, /'导入'/);
  // 先关菜单，再打开文件对话框
  assert.ok(
    importBlock.indexOf('setOpen(false)') !== -1
      && importBlock.indexOf('setOpen(false)') < importBlock.indexOf('importFilesPicker.pick('),
    '应先关闭菜单再触发文件选择',
  );

  // 右键图片的操作菜单不显示「导入」
  const imageBranch = menuSource.slice(imageBranchStart, importStart);
  assert.doesNotMatch(imageBranch, /导入/);
});

test('工具栏入口不传位置（沿用默认的找空位排布）', () => {
  assert.match(toolbarSource, /onClick=\{\(\) => importFilesPicker\.pick\(\)\}/);
  // 工具栏菜单项文案已从「导入图片」改为通用「导入文件」
  assert.match(toolbarSource, /'导入文件中…' : '导入文件'/);
});

test('Canvas 把右键位置透传给导入并落到建节点', () => {
  // 工具栏与右键菜单两个入口共用同一个导入回调，且没有别的写法
  assert.equal((canvasSource.match(/onImportFiles:/g) || []).length, 2, '应只有工具栏与右键菜单两个入口');
  assert.equal((canvasSource.match(/onImportFiles: importFiles,/g) || []).length, 2, '两个入口应使用同一个导入回调');

  // 右键菜单拿到的是最近一次右键处的画布坐标
  const ctxStart = canvasSource.indexOf('canvasContextMenuProps={{');
  const ctxEnd = canvasSource.indexOf('imageSelectionMenuProps,', ctxStart);
  assert.ok(ctxStart >= 0 && ctxEnd > ctxStart, '应有 canvasContextMenuProps');
  const ctxBlock = canvasSource.slice(ctxStart, ctxEnd);
  assert.match(ctxBlock, /onImportFiles: importFiles,/);
  assert.match(
    ctxBlock,
    /contextMenuPosition: contextMenu\s*\?\s*\{ x: contextMenu\.flowX, y: contextMenu\.flowY \}\s*:\s*null,/,
  );
});

test('buildImageNodes/buildVideoNodes/buildTextNodes：指定落点时不避让已有节点，缺省仍避让', () => {
  // 三个 builder 同款落点语义：右键「导入」的首节点左上角对齐 position、obstacles 置空
  assert.equal((imageOutputsSource.match(/const anchor = opts\.position\s*\?\s*opts\.position/g) || []).length, 3,
    '图片/视频/文本三个 builder 都应支持 opts.position');
  assert.equal((imageOutputsSource.match(/const obstacles = opts\.position \? \[\] : prevNodes;/g) || []).length, 3,
    '图片/视频/文本三个 builder 都应在指定落点时不避让');
  assert.match(imageOutputsSource, /findFreePositions\(\s*anchor, cellW, cellH, urls\.length, obstacles,/);
  // 文本节点：正文进 data.output.text，可连线传递
  assert.match(imageOutputsSource, /function buildTextNodes\(prevNodes, texts, opts\)/);
  assert.match(imageOutputsSource, /output: \{ text: typeof text\?\.content === 'string' \? text\.content : '' \}/);
});

test('useImportNodes：混合批次一次 setNodes 建齐，右键落点分块沿 y 链式下移', () => {
  assert.match(imageOutputsSource, /export function useImportNodes\(\{ setNodes, onPendingChange \}\)/);
  const importNodesSource = imageOutputsSource.slice(imageOutputsSource.indexOf('export function useImportNodes'));
  assert.match(importNodesSource, /const imageItems = \(batch\?\.images \|\| \[\]\)\.filter\(\(item\) => item\?\.url\)/);
  assert.match(importNodesSource, /const videoItems = \(batch\?\.videos \|\| \[\]\)\.filter\(\(item\) => item\?\.url\)/);
  assert.match(importNodesSource, /const textItems = \(batch\?\.texts \|\| \[\]\)\.filter\(\(item\) => item && typeof item\.content === 'string'\)/);
  // 右键落点：块间沿 y 链式下移（上一块底边 + 40），不避让已有节点
  assert.match(importNodesSource, /anchor = \{ x: anchor\.x, y: bottom \+ 40 \};/);
  // 默认锚点：后续块把已新增节点并入障碍，互相避让
  assert.match(importNodesSource, /obstacles = \[\.\.\.obstacles, \.\.\.block\.additions\];/);
  // 图片尺寸探测（图片节点按真实宽高定尺寸）+ 画布忙碌计数
  assert.match(importNodesSource, /await Promise\.all\(imageItems\.map\(\(item\) => loadImageDimensions\(item\.url\)\)\)/);
  assert.match(importNodesSource, /onPendingChange\?\.\(1\)/);
  assert.match(importNodesSource, /onPendingChange\?\.\(-1\)/);
  // 单次 setNodes：三个块都在同一个 updater 里追加
  const setNodesCount = (importNodesSource.match(/setNodes\(\(prev\) => \{/g) || []).length;
  assert.equal(setNodesCount, 1, '混合批次应只调用一次 setNodes');
});

test('拖入与导入共用同一套文件类型识别（useNodeCrud 不再维护本地副本）', () => {
  assert.match(nodeCrudSource, /from '\.\.\/utils\/file-import'/);
  assert.doesNotMatch(nodeCrudSource, /const MEDIA_FILE_TYPE_RE = /);
  assert.doesNotMatch(nodeCrudSource, /const TEXT_FILE_RE = /);
  assert.doesNotMatch(nodeCrudSource, /const isTextFileType = /);
  assert.doesNotMatch(nodeCrudSource, /const isDroppableFileType = /);
  assert.doesNotMatch(nodeCrudSource, /function readTextFileContent/);
});

test('旧 useImportImagesPicker 已删除（不再有 image-only 导入口）', () => {
  const hooksDir = fs.readdirSync(new URL('../hooks/', import.meta.url));
  assert.ok(!hooksDir.includes('useImportImagesPicker.js'), 'useImportImagesPicker.js 应已重命名为 useImportFilesPicker.js');
});

test('落点排布：首图左上角正好在右键位置，其余向右排开，不被已有节点推走', () => {
  // 以下参数与 buildImageNodes 中的取值保持一致（源码变了这里要跟着改）
  assert.match(imageOutputsSource, /const gap = 40;/);
  assert.match(imageOutputsSource, /cols: Math\.min\(3, Math\.max\(1, urls\.length\)\)/);
  const opts = { gap: 40, direction: 'right', cols: 3 };
  const cell = { w: 280, h: 220 };
  const rightClick = { x: 640, y: 360 };

  const placed = findFreePositions(rightClick, cell.w, cell.h, 4, [], opts);
  assert.deepEqual(placed, [
    { x: 640, y: 360 },
    { x: 960, y: 360 },
    { x: 1280, y: 360 },
    { x: 1600, y: 360 },
  ]);

  // 对照：同样场景若把已有节点当障碍（工具栏默认导入），第 2 张会被推离原位
  const obstacle = [{ id: 'existing', position: { x: 960, y: 360 }, width: cell.w, height: cell.h }];
  const avoided = findFreePositions(rightClick, cell.w, cell.h, 4, obstacle, opts);
  assert.deepEqual(avoided[0], rightClick);
  assert.notDeepEqual(avoided[1], placed[1]);
});
