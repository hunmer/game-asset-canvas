#!/usr/bin/env node
/**
 * Recursive mirror of https://iamgatz.github.io/Bone-2D/ (Vite SPA deployed build)
 * into src/vendor/bone-2d/ — the gh-pages 成品 of iamgatz/Bone-2D.
 *
 * Usage: node scripts/mirror-bone2d.mjs [outDir]
 *   (default outDir = <repo>/src/vendor/bone-2d)
 *
 * Why not plain `wget -m`: the app's JS bundle lazily imports hashed chunks and
 * fetches asset files (images/wasm/json) that never appear as HTML tags, and
 * wget does not parse JS. So we fetch index.html, extract references from
 * HTML/JS/CSS/JSON, and recurse until the closure is exhausted.
 *
 * References are normalized to repo-relative paths under the site root so the
 * mirror can be served from any base path (host serves it under
 * /api/mini-apps/game-asset-canvas/src/file/vendor/bone-2d/).
 *
 * After mirroring: re-run `node pack.mjs`; update src/vendor/bone-2d/README.md
 * (mirror date + upstream commit); verify the toolbar entry still opens.
 */
import { mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = 'https://iamgatz.github.io/Bone-2D/';
const repoDir = fileURLToPath(new URL('..', import.meta.url));
const OUT = process.argv[2] || path.join(repoDir, 'src/vendor/bone-2d');

// file kinds we recurse into for further references
const TEXTUAL = /\.(js|mjs|css|html|json|xml|txt|svg|map)$/i;

const done = new Set();      // fetched ok
const failed = [];           // {url, status} for review
const seen = new Set();      // enqueued ever
const queue = ['index.html', 'og.jpg', 'sitemap.xml', 'robots.txt', 'manifest.webmanifest'];

/** Normalize a discovered reference to a site-relative file path. Returns null if not local. */
function normalizeRef(ref, fromPath) {
  if (!ref) return null;
  ref = String(ref).trim();
  if (!ref || ref.startsWith('data:') || ref.startsWith('blob:') || ref.startsWith('mailto:')) return null;
  ref = ref.split('#')[0];
  if (!ref || ref === '') return null;
  let url;
  if (/^https?:\/\//i.test(ref)) {
    if (!ref.startsWith(BASE)) return null; // external
    url = ref.slice(BASE.length);
  } else if (ref.startsWith('//')) {
    return null;
  } else {
    // resolve relative to the directory of the referring file
    const dir = fromPath && fromPath.includes('/') ? fromPath.slice(0, fromPath.lastIndexOf('/') + 1) : '';
    url = ref.startsWith('/') ? ref.replace(/^\/Bone-2D\/?/i, '') : path.posix.normalize(path.posix.join(dir, ref));
  }
  url = url.split('?')[0];
  if (!url || url.startsWith('../') || url === 'Bone-2D' || url === '') return null;
  if (url.endsWith('/')) url += 'index.html';
  return url;
}

/** Extract candidate references from text content based on file type. */
function extractRefs(text, filePath) {
  const refs = new Set();
  const isJs = /\.(js|mjs)$/i.test(filePath);
  const isCss = /\.css$/i.test(filePath);
  const isHtml = /\.html?$/i.test(filePath);
  const isJson = /\.json$/i.test(filePath) || /\.webmanifest$/i.test(filePath);

  if (isHtml) {
    for (const m of text.matchAll(/(?:src|href|content|poster)\s*=\s*["']([^"']+)["']/gi)) refs.add(m[1]);
    // inline JSON-LD blocks
    for (const m of text.matchAll(/"image"\s*:\s*"([^"]+)"/gi)) refs.add(m[1]);
  }
  if (isCss) {
    for (const m of text.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/gi)) refs.add(m[1]);
  }
  if (isJs) {
    // quoted strings that look like asset paths
    for (const m of text.matchAll(/["'`]((?:\.\/|\.\.\/|\/Bone-2D\/|assets\/|\.\/assets\/)?[A-Za-z0-9_\-./]+\.(?:js|mjs|css|wasm|png|jpe?g|svg|webp|gif|avif|json|webmanifest|mp3|ogg|wav|flac|woff2?|otf|ttf|glb|gltf|bin|hdr|ktx2|spine|skel|atlas|txt|xml|mp4|webm))["'`]/gi)) {
      refs.add(m[1]);
    }
    // new URL("assets/x", import.meta.url)
    for (const m of text.matchAll(/new\s+URL\(\s*["'`]([^"'`]+)["'`]\s*,\s*[^)]*\)/gi)) refs.add(m[1]);
  }
  if (isJson) {
    for (const m of text.matchAll(/"(?:url|src|href|path|file|image)"\s*:\s*"([^"]+)"/gi)) refs.add(m[1]);
  }
  if (/\.xml$/i.test(filePath)) {
    for (const m of text.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)) refs.add(m[1]);
  }
  return [...refs];
}

async function fetchAndSave(relPath) {
  const url = BASE + relPath;
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) {
    failed.push({ url, status: res.status });
    return null;
  }
  const buf = Buffer.from(await res.arrayBuffer());
  const dest = path.join(OUT, relPath);
  await mkdir(path.dirname(dest), { recursive: true });
  await writeFile(dest, buf);
  done.add(relPath);
  console.log(`ok ${res.status} ${relPath} (${buf.length}b)`);
  const contentType = res.headers.get('content-type') || '';
  const textual = TEXTUAL.test(relPath) || contentType.startsWith('text/') || contentType.includes('json') || contentType.includes('javascript') || contentType.includes('xml');
  if (textual) return buf.toString('utf8');
  return null;
}

async function main() {
  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });
  for (const p of queue) seen.add(p);

  while (queue.length) {
    const relPath = queue.shift();
    let text;
    try {
      text = await fetchAndSave(relPath);
    } catch (e) {
      failed.push({ url: BASE + relPath, status: String(e) });
      continue;
    }
    if (text == null) continue;
    const refs = extractRefs(text, relPath);
    for (const ref of refs) {
      const norm = normalizeRef(ref, relPath);
      if (norm && !seen.has(norm) && !norm.includes('\\') && norm.length < 300) {
        seen.add(norm);
        queue.push(norm);
      }
    }
  }

  console.log('\n=== SUMMARY ===');
  console.log(`downloaded: ${done.size} files`);
  console.log(`failed: ${failed.length}`);
  for (const f of failed) console.log(`  ${f.status} ${f.url}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
