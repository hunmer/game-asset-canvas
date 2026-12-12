let pending;

// vendor 目录不参与宿主启动预读，多个节点共享请求，失败可重试。
export function loadGalleryLibraries() {
  if (!pending) {
    pending = Promise.resolve().then(async () => {
      const response = await fetch(window.AgentSpaces.srcFileUrl('vendor/gallery/catalog.json'));
      if (!response.ok) throw new Error('图库加载失败 ' + response.status);
      return createGalleryLibraries(await response.json());
    }).catch((error) => {
      pending = null;
      throw error;
    });
  }
  return pending;
}

export function createGalleryLibraries(catalog) {
  const GALLERY_LIBRARIES = Object.fromEntries(Object.entries(catalog).map(([type, entry]) => {
    const byId = new Map(entry.rows.map((row) => [row[0], row]));
    const counts = new Map();
    entry.rows.forEach((row) => counts.set(row[1], (counts.get(row[1]) || 0) + 1));
    return [type, {
      TITLE: entry.title,
      COUNT: entry.rows.length,
      ITEMS: entry.rows.map((row) => row.slice(0, 3)),
      CATEGORIES: Array.from(counts, ([name, count]) => ({ name, count })),
      thumbUrl: (id) => byId.get(id)?.[3] || '',
      rawUrl: (id) => byId.get(id)?.[4] || '',
    }];
  }));

  /**
   * 合并图库节点（NODE_TYPES.galleryLibrary）的库展示顺序。
   * 目录注册顺序即 chip 顺序：服装 → 动画服装 → 脸型 → 姿势 → 深度 → 二次元。
   */
  const GALLERY_LIBRARY_ORDER = Object.keys(GALLERY_LIBRARIES);

  /** 六库总张数（合并节点卡片摘要用） */
  const GALLERY_LIBRARY_TOTAL = GALLERY_LIBRARY_ORDER.reduce(
    (sum, key) => sum + (GALLERY_LIBRARIES[key]?.COUNT || 0),
    0,
  );

  /**
   * 按库顺序汇总跨库已选（合并图库节点的输出 = 跨库已选并集）。
   * @param {Record<string, {selectedIds?: string[]}>} browsing 每库浏览状态
   * @returns {Array<{key: string, id: string}>} 顺序：按 GALLERY_LIBRARY_ORDER 库序 + 库内选择序
   */
  function collectGallerySelection(browsing) {
    const entries = [];
    for (const key of GALLERY_LIBRARY_ORDER) {
      const ids = Array.isArray(browsing?.[key]?.selectedIds) ? browsing[key].selectedIds : [];
      for (const id of ids) entries.push({ key, id });
    }
    return entries;
  }
  return { GALLERY_LIBRARIES, GALLERY_LIBRARY_ORDER, GALLERY_LIBRARY_TOTAL, collectGallerySelection };
}
