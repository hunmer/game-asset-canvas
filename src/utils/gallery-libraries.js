import catalog from '../catalogs/gallery-catalog.js';

export const GALLERY_LIBRARIES = Object.fromEntries(Object.entries(catalog).map(([type, entry]) => {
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

export function isGalleryNodeType(type) {
  return Object.prototype.hasOwnProperty.call(GALLERY_LIBRARIES, type);
}
