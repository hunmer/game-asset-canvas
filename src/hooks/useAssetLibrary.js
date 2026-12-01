import { useCallback, useEffect, useState } from 'react';
import { assetLibraryConfigPath, onAnyConfigChanged } from '../utils/storage';
import { getAssetType, sanitizeFsName } from '../utils/asset-library';
import { WORKSPACES_CONFIG } from '../utils/constants';

// 文件去重窗口：嵌套 dropzone（外层 Dropzone + 内层 FileUpload）会在拖拽时同时触发 onDrop，
// 导致同一文件被上传两次。按 name+size+lastModified 签名，DEDUPE_WINDOW_MS 内只处理一次。
const DEDUPE_WINDOW_MS = 2000;
const recentSignatures = new Map();
function fileSignature(f) {
  return `${f.name}|${f.size}|${f.lastModified}`;
}
function consumeFile(f) {
  const sig = fileSignature(f);
  const now = Date.now();
  // 清理过期签名
  for (const [k, t] of recentSignatures) {
    if (now - t > DEDUPE_WINDOW_MS) recentSignatures.delete(k);
  }
  if (recentSignatures.has(sig)) return false; // 重复，跳过
  recentSignatures.set(sig, now);
  return true;
}

// 「打开文件夹位置」：素材库分类在磁盘上的根文件夹名（位于工作区基目录下）
const ASSET_FOLDER_ROOT = '素材库';
// 复制并发数：串行太慢（百图分类要数十秒），过高会压垮宿主同步写文件
const SYNC_CONCURRENCY = 6;

// 探测宿主机绝对路径文件是否已存在（localFileUrl + HEAD）：
// 404 = 明确缺失；200 / 415（.md/.txt 不在 local-file MIME 白名单）都视为已存在。
// 无 localFileUrl 能力或请求异常时按缺失处理（重拷覆盖，幂等无害）。
async function localFileExists(as, absPath) {
  try {
    const url = as?.localFileUrl?.(absPath);
    if (!url) return false;
    const res = await fetch(url, { method: 'HEAD' });
    return res.status !== 404;
  } catch {
    return false;
  }
}

/**
 * 素材库：按工作区隔离到 configs/workspaces/<id>/asset-library.json。
 * 通过服务端单写者持久化，getConfig 读取 + onAnyConfigChanged 多端同步（三重读取）。
 *
 * 数据结构：{ categories: [{ id, name, createdAt, assets: [{ id, url, name, type, mimeType, text?, size, uploadedAt }] }] }
 *
 * @param {string} workspaceId 当前工作区 id
 * @returns {{
 *   categories: array,
 *   createCategory: (name?:string)=>Promise,
 *   renameCategory: (id:string, name:string)=>Promise,
 *   deleteCategory: (id:string)=>Promise,
 *   addAsset: (categoryId:string, asset:{url,name?,size?})=>Promise,
 *   removeAsset: (categoryId:string, assetId:string)=>Promise,
 *   uploadFiles: (categoryId:string, files:File[])=>Promise, // 上传文件并 addAsset
 *   uploadingCount: number, // 正在上传的文件数
 *   openCategoryFolder: (category:object)=>Promise<{path?:string, copied?:number, skipped?:number, failed?:number, empty?:boolean, error?:string}>,
 *   folderSyncing: {[categoryId]:{done:number,total:number,mode?:'copy'|'sync'}}, // 分类文件夹同步进度（进行中才有键）
 *   syncCategoryFolder: (category:object)=>Promise<{ok?:boolean, error?:string, added?:number, removed?:number, renamed?:number, unchanged?:number, unsupported?:number, library?:object}>,
 * }}
 */
export default function useAssetLibrary(workspaceId) {
  const [categories, setCategories] = useState([]);
  const [uploadingCount, setUploadingCount] = useState(0);

  useEffect(() => {
    const as = window.AgentSpaces;
    const target = assetLibraryConfigPath(workspaceId);
    const apply = (value) => {
      const cats = value && Array.isArray(value.categories) ? value.categories : [];
      // [asset-label-debug] 收到素材库变更：分类数/总资产数/首个分类前几个 url，定位广播是否回传
      const allUrls = cats.flatMap((c) => (c.assets || []).map((a) => a.url));
      console.log('[asset-label-debug] useAssetLibrary apply', {
        catCount: cats.length,
        assetCount: allUrls.length,
        sample: allUrls.slice(0, 5),
      });
      setCategories(cats);
    };
    // 三重读取：getConfig 快照 + onConfigReady 兜底 + onAnyConfigChanged 多端同步
    apply(as?.getConfig?.(target));
    const unsubReady = as?.onConfigReady?.((configs) => apply(configs?.[target]));
    const unsub = onAnyConfigChanged((path, value) => {
      if (path !== target) return;
      apply(value);
    });
    return () => {
      try { unsub(); } catch {}
      try { unsubReady?.(); } catch {}
    };
  }, [workspaceId]);

  const createCategory = useCallback(async (name) => {
    return window.AgentSpaces?.invokeService?.('create_category', { workspaceId, name });
  }, [workspaceId]);

  // 应用分类预设（如「2D游戏」九分类）：服务端批量建分类、同名跳过，返回 { library, createdNames }
  const applyCategoryPreset = useCallback(async (names) => {
    return window.AgentSpaces?.invokeService?.('create_categories', { workspaceId, names });
  }, [workspaceId]);

  const renameCategory = useCallback(async (id, name) => {
    return window.AgentSpaces?.invokeService?.('rename_category', { workspaceId, id, name });
  }, [workspaceId]);

  const deleteCategory = useCallback(async (id) => {
    return window.AgentSpaces?.invokeService?.('delete_category', { workspaceId, id });
  }, [workspaceId]);

  const addAsset = useCallback(async (categoryId, asset) => {
    return window.AgentSpaces?.invokeService?.('add_asset', {
      workspaceId,
      categoryId,
      asset,
    });
  }, [workspaceId]);

  const removeAsset = useCallback(async (categoryId, assetId) => {
    return window.AgentSpaces?.invokeService?.('remove_asset', {
      workspaceId,
      categoryId,
      assetId,
    });
  }, [workspaceId]);

  // 更新资产字段（title/name/url）。categoryId 可选，不传则全库按 assetId 查找
  const updateAsset = useCallback(async (categoryId, assetId, patch) => {
    return window.AgentSpaces?.invokeService?.('update_asset', {
      workspaceId,
      categoryId,
      assetId,
      patch,
    });
  }, [workspaceId]);

  // 移动资产到另一分类（原子操作：源删除 + 目标追加，服务端按 url 去重）
  const moveAsset = useCallback(async (fromCategoryId, assetId, toCategoryId) => {
    return window.AgentSpaces?.invokeService?.('move_asset', {
      workspaceId,
      fromCategoryId,
      assetId,
      toCategoryId,
    });
  }, [workspaceId]);

  // ---- 打开分类文件夹位置 ----
  // 把分类内素材复制到宿主机目录的 素材库/<分类名>/ 下（saveImageToDir 支持子路径并自动建目录），
  // 再用 revealAbsolutePath 在系统文件管理器定位该分类文件夹。
  // - 基目录：工作区设了 directory（workspaces.json）用之；否则用 get_canvas_data_directory
  //   （configs/workspaces/<id>/，即画布数据所在目录），保证无自定义目录的工作区也可用。
  // - 增量同步：先经 localFileUrl HEAD 探测目标文件是否已存在（404 才算缺失），已存在则跳过，
  //   避免大分类每次点击都全量重拷。磁盘文件是复制出来的副本，不随素材库删除/改名回收。
  // - 并发复制（SYNC_CONCURRENCY）+ folderSyncing 暴露进度 { [categoryId]: { done, total } }。
  const [folderSyncing, setFolderSyncing] = useState({});

  const openCategoryFolder = useCallback(async (category) => {
    const as = window.AgentSpaces;
    if (typeof as?.saveImageToDir !== 'function' || typeof as?.revealAbsolutePath !== 'function') {
      return { error: '当前宿主不支持复制文件或打开文件夹' };
    }
    const assets = (category?.assets || []).filter((a) => a?.url);
    if (!assets.length) return { empty: true };

    // 基目录：优先工作区自定义 directory，取不到再走服务端画布数据目录
    let base;
    try {
      const manifest = as.getConfig?.(WORKSPACES_CONFIG);
      base = manifest?.workspaces?.find((w) => w?.id === workspaceId)?.directory;
    } catch { /* 快照读取失败，走服务端兜底 */ }
    if (!base) {
      try {
        const res = await as.invokeService?.('get_canvas_data_directory', { workspaceId });
        base = res?.dataDirectory;
      } catch { /* 兜底也失败则报错返回 */ }
    }
    if (!base) return { error: '无法确定工作区数据目录' };
    base = String(base).replace(/[/\\]+$/, '');
    const catDir = sanitizeFsName(category.name, 120) || category.id;
    const relDir = `${ASSET_FOLDER_ROOT}/${catDir}`;
    const categoryAbsDir = `${base}/${relDir}`;

    // 目标文件名：消毒 + 同批同名去重（重名追加 -2/-3 序号，插在扩展名前）
    const seen = new Map();
    const planned = assets.map((asset) => {
      let name = sanitizeFsName(asset.name, 180) || String(asset.id || 'asset');
      const lower = name.toLowerCase();
      const count = (seen.get(lower) || 0) + 1;
      seen.set(lower, count);
      if (count > 1) {
        const dot = name.lastIndexOf('.');
        name = dot > 0 ? `${name.slice(0, dot)}-${count}${name.slice(dot)}` : `${name}-${count}`;
      }
      return { asset, fileName: name };
    });

    setFolderSyncing((prev) => ({ ...prev, [category.id]: { done: 0, total: planned.length } }));
    let copied = 0;
    let skipped = 0;
    let failed = 0;
    const queue = [...planned];
    const bumpDone = () => setFolderSyncing((prev) => {
      const cur = prev[category.id] || { done: 0, total: planned.length };
      return { ...prev, [category.id]: { ...cur, done: cur.done + 1 } };
    });
    const worker = async () => {
      while (queue.length) {
        const job = queue.shift();
        try {
          if (await localFileExists(as, `${categoryAbsDir}/${job.fileName}`)) {
            skipped += 1;
          } else {
            await as.saveImageToDir(job.asset.url, base, `${relDir}/${job.fileName}`);
            copied += 1;
          }
        } catch {
          failed += 1;
        }
        bumpDone();
      }
    };
    try {
      await Promise.all(Array.from({ length: Math.min(SYNC_CONCURRENCY, queue.length) }, worker));
    } finally {
      setFolderSyncing((prev) => {
        const next = { ...prev };
        delete next[category.id];
        return next;
      });
    }

    if (copied + skipped > 0) {
      try {
        await as.revealAbsolutePath(categoryAbsDir);
      } catch (error) {
        return { path: categoryAbsDir, copied, skipped, failed, error: `素材已复制，但打开文件夹失败：${error?.message || error}` };
      }
    }
    return { path: categoryAbsDir, copied, skipped, failed };
  }, [workspaceId]);

  // ---- 文件夹 → 分类 反向同步 ----
  // 服务端一把梭：读宿主机 素材库/<分类名>/ 文件夹，按内容哈希/文件名匹配后增删改分类数据并广播。
  // 匹配/导入逻辑在 services/canvas.js sync_asset_category_from_folder（含 md/txt 等文本导入，
  // 走服务端 fs 读写，不受宿主 local-file 路由 MIME 白名单限制）。
  // folderSyncing 期间置 { done:0, total:0, mode:'sync' }（菜单显示「同步中…」）。
  // 返回 { ok, error?, added, removed, renamed, unchanged, unsupported, library }。
  const syncCategoryFolder = useCallback(async (category) => {
    if (!category?.id) return { ok: false, error: '分类无效' };
    setFolderSyncing((prev) => ({ ...prev, [category.id]: { done: 0, total: 0, mode: 'sync' } }));
    try {
      const res = await window.AgentSpaces?.invokeService?.('sync_asset_category_from_folder', {
        workspaceId,
        categoryId: category.id,
      });
      if (!res) return { ok: false, error: '当前宿主不支持服务调用' };
      return res;
    } catch (error) {
      return { ok: false, error: error?.message || String(error) };
    } finally {
      setFolderSyncing((prev) => {
        const next = { ...prev };
        delete next[category.id];
        return next;
      });
    }
  }, [workspaceId]);

  // 上传文件并 addAsset：对每个 File 调 window.AgentSpaces.uploadFile 拿 http URL，
  // 上传成功后写入对应分类。串行执行（性能足够，并发优化见 handoff 后续）。
  // 抛错不中断后续文件，单个失败仅跳过。
  // 注意：嵌套 dropzone 会在拖拽时同时触发外层 Dropzone 和内层 FileUpload，consumeFile 去重保证只上传一次。
  const uploadFiles = useCallback(async (categoryId, files) => {
    const as = window.AgentSpaces;
    if (!as?.uploadFile || !Array.isArray(files) || files.length === 0) return;
    const unique = files.filter((file) => /\.(md|txt)$/i.test(file.name || '') || /^image\//i.test(file.type || '') || /\.(png|jpe?g|gif|webp|svg|avif|bmp|ico|tiff?)$/i.test(file.name || '')).filter(consumeFile);
    if (unique.length === 0) return; // 全部是近窗口内重复，跳过
    setUploadingCount((n) => n + unique.length);
    try {
      for (const file of unique) {
        try {
          const type = getAssetType({ name: file.name, mimeType: file.type });
          const text = type === 'text' ? await file.text() : undefined;
          const mimeType = type === 'text'
            ? (/^text\//i.test(file.type || '') ? file.type : /\.md$/i.test(file.name || '') ? 'text/markdown' : 'text/plain')
            : file.type || undefined;
          const res = await as.uploadFile(file);
          const url = res?.url || res?.httpPath;
          if (!url) continue;
          await addAsset(categoryId, {
            id: `ast-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
            url,
            type,
            mimeType,
            ...(type === 'text' ? { text } : {}),
            name: file.name || 'untitled',
            // 标题：去扩展名的文件名，便于素材库展示与检索
            title: (() => { const f = file.name || ''; const d = f.lastIndexOf('.'); return d > 0 ? f.slice(0, d) : ''; })() || undefined,
            size: file.size || 0,
            uploadedAt: Date.now(),
          });
        } catch {
          // 单个文件失败跳过，不影响其他文件
        }
      }
    } finally {
      setUploadingCount((n) => Math.max(0, n - unique.length));
    }
  }, [workspaceId, addAsset]);

  return {
    categories,
    createCategory,
    applyCategoryPreset,
    renameCategory,
    deleteCategory,
    addAsset,
    removeAsset,
    updateAsset,
    moveAsset,
    uploadFiles,
    uploadingCount,
    openCategoryFolder,
    folderSyncing,
    syncCategoryFolder,
  };
}
