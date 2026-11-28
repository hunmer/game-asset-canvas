// gen-thumbs.cjs — 无头批量生成动作缩略图（中间帧，south 视角）
// 依赖全局 playwright（NODE_PATH 指向全局 node_modules）+ 本机 Google Chrome：
//   NODE_PATH=$(npm root -g) node gen-thumbs.cjs [--size=128] [--only=id1,id2]
// 产物：thumbs/<动作id>.png；之后 node build.cjs 内嵌进单文件 HTML。
// 重新生成请先删掉 thumbs/ 目录。
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const ROOT = __dirname;
const args = Object.fromEntries(process.argv.slice(2).map(a => {
  const m = a.replace(/^--/, "").split("=");
  return [m[0], m.length > 1 ? m[1] : true];
}));
const SIZE = parseInt(args.size || "128", 10);
const ONLY = args.only ? String(args.only).split(",") : null;

const meta = JSON.parse(fs.readFileSync(path.join(ROOT, "motions-meta.json"), "utf8"));
const htmlPath = path.join(ROOT, "pixellab-anim-preview.html");
const outDir = path.join(ROOT, "thumbs");
fs.mkdirSync(outDir, { recursive: true });

const targets = meta.filter(m => !ONLY || ONLY.includes(m.value));
if (fs.readdirSync(outDir).some(f => f.endsWith(".png"))) {
  console.warn("注意：thumbs/ 目录已有 PNG，本次产物会覆盖同名文件");
}

(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 960 }, deviceScaleFactor: 1 });
  page.on("pageerror", e => console.error("[pageerror]", e.message));
  await page.goto("file://" + htmlPath, { waitUntil: "load", timeout: 60000 });
  await page.waitForFunction("typeof window.__captureThumb === 'function'", null, { timeout: 30000 });

  let done = 0, failed = [];
  for (const m of targets) {
    const dataUrl = await page.evaluate(
      ([id, size]) => window.__captureThumb(id, null, size),
      [m.value, SIZE]
    );
    if (!dataUrl || !/^data:image\/png;base64,/.test(dataUrl)) {
      failed.push(m.value);
      continue;
    }
    fs.writeFileSync(path.join(outDir, m.value + ".png"), Buffer.from(dataUrl.split(",")[1], "base64"));
    done++;
    if (done % 20 === 0) console.log("…", done, "/", targets.length);
  }

  const total = fs.readdirSync(outDir).filter(f => f.endsWith(".png")).length;
  const bytes = fs.readdirSync(outDir).filter(f => f.endsWith(".png"))
    .reduce((s, f) => s + fs.statSync(path.join(outDir, f)).size, 0);
  console.log(`完成：本次生成 ${done}/${targets.length}，thumbs/ 共 ${total} 张，合计 ${(bytes / 1024).toFixed(0)} KB`);
  if (failed.length) { console.error("失败动作:", failed.join(", ")); process.exitCode = 1; }
  await browser.close();
})();
