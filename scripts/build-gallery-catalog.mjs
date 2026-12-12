// Refresh the on-demand search index; images remain at their upstream URLs.
import fs from 'node:fs/promises';

const repo = 'Deeyu/ai-costume-gallery-zh';
const response = await fetch(`https://api.github.com/repos/${repo}/commits/main`);
if (!response.ok) throw new Error(`Cannot resolve gallery revision: ${response.status}`);
const { sha } = await response.json();
const sources = [
  ['costumeGallery', '服装库', 'data/costume-zh.json'],
  ['costumeAnimeGallery', '动画服装库', 'costume-anime/data/costume-zh.json'],
  ['portraitGallery', '脸型库', 'portrait/data/portrait-zh.json'],
  ['poseGallery', '姿势库', 'pose/data/pose-zh.json'],
  ['depthGallery', '深度库', 'depth/data/depth-zh.json'],
  ['animeGallery', '二次元库', 'anime/data/anime-zh.json'],
];
const libraries = Object.fromEntries(await Promise.all(sources.map(async ([type, title, path]) => {
  const result = await fetch(`https://raw.githubusercontent.com/${repo}/${sha}/${path}`);
  if (!result.ok) throw new Error(`${path}: ${result.status}`);
  const items = await result.json();
  if (!Array.isArray(items) || !items.length) throw new Error(`Empty gallery: ${path}`);
  return [type, { title, rows: items.map((item) => [
    item.id, item['分类'] || item['类型'] || '其他', item['检索'] || item['关键词'] || item.id,
    new URL(item['缩略图'], 'https://deeyu.github.io/ai-costume-gallery-zh/').href,
    new URL(item['原图'], 'https://deeyu.github.io/ai-costume-gallery-zh/').href,
  ]) }];
})));
const directory = new URL('../src/catalogs/', import.meta.url);
await fs.mkdir(directory, { recursive: true });
const assets = new URL('../src/vendor/gallery/', import.meta.url);
await fs.mkdir(assets, { recursive: true });
await fs.writeFile(new URL('catalog.json', assets), JSON.stringify(libraries) + '\n');
const notices = await fetch(`https://raw.githubusercontent.com/${repo}/${sha}/THIRD_PARTY_NOTICES.md`);
if (!notices.ok) throw new Error(`Gallery notices: ${notices.status}`);
await fs.writeFile(new URL('GALLERY_NOTICES.md', directory), await notices.text());
console.log(Object.fromEntries(Object.entries(libraries).map(([type, library]) => [type, library.rows.length])));
