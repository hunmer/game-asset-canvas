/**
 * 通用画布节点选择对话框（CanvasNodePickerDialog）的纯函数支撑。
 * 条目由调用方构造（业务语义解耦），这里只做关键词过滤与类型筛选选项。
 */

/**
 * 关键词过滤：空格分词，AND 语义（全部命中才保留）；匹配 title / typeLabel / subtitle。
 * 大小写不敏感；query 为空白时原样返回（同一数组引用，调用方 useMemo 友好）。
 *
 * @param {Array<{id:string,title:string,typeLabel?:string,subtitle?:string}>} items
 * @param {string} query
 * @returns {Array} 过滤后的条目
 */
export function filterNodePickerItems(items = [], query = '') {
  const terms = String(query || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  const list = Array.isArray(items) ? items : [];
  if (!terms.length) return list;
  return list.filter((item) => {
    const haystack = [item?.title, item?.typeLabel, item?.subtitle]
      .map((part) => (typeof part === 'string' ? part.toLowerCase() : ''))
      .join('\n');
    return terms.every((term) => haystack.includes(term));
  });
}

/**
 * 从条目提取类型筛选选项（typeLabel 去重；按出现次数降序，同数按 label 排序）。
 */
export function buildNodePickerTypeOptions(items = []) {
  const counts = new Map();
  for (const item of Array.isArray(items) ? items : []) {
    const label = item?.typeLabel;
    if (!label) continue;
    counts.set(label, (counts.get(label) || 0) + 1);
  }
  return [...counts.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'zh-Hans-CN'));
}

const FILTER_FIELD_GETTERS = {
  type: (item) => [item?.typeLabel].filter((value) => value != null),
  hasOutput: (item) => (item?.hasOutput === true ? [true] : item?.hasOutput === false ? [false] : []),
};

function filterMatches(item, filter) {
  const getter = FILTER_FIELD_GETTERS[filter?.field];
  if (!getter) return true;
  const values = getter(item);
  const target = Array.isArray(filter.values) ? filter.values : [];
  const hasIntersect = target.some((value) => values.includes(value));
  switch (filter.operator) {
    case 'is':
    case 'equals':
      return target.length === 1 && values.length === 1 && values[0] === target[0];
    case 'is_not':
    case 'not_equals':
      return !(target.length === 1 && values.length === 1 && values[0] === target[0]);
    case 'is_any_of':
    case 'includes':
    case 'includes_any_of':
      return hasIntersect;
    case 'is_not_any_of':
    case 'excludes':
      return !hasIntersect;
    case 'includes_all':
      return target.every((value) => values.includes(value));
    case 'excludes_all':
      return !target.every((value) => values.includes(value));
    case 'empty':
      return values.length === 0;
    case 'not_empty':
      return values.length > 0;
    default:
      return true;
  }
}

export function applyNodePickerFilters(items = [], filters = []) {
  const list = Array.isArray(items) ? items : [];
  const active = Array.isArray(filters) ? filters.filter(Boolean) : [];
  if (!active.length) return list;
  return active.reduce((result, filter) => result.filter((item) => filterMatches(item, filter)), list);
}
