/* 临时验证（验证后删除）：header 队列缩略图点击切换动作 */
const fs = require("fs"); const path = require("path"); const http = require("http");
const { chromium } = require("playwright");
const ROOT = __dirname; const HTML = "pixellab-anim-preview.html";
let passed = 0, failed = 0;
const ok = (c, n, e) => { c ? (passed++, console.log("  ✓ " + n)) : (failed++, console.log("  ✗ " + n + (e ? "  [" + e + "]" : ""))); };

async function main() {
  const server = http.createServer((req, res) => {
    const p = path.join(ROOT, decodeURIComponent(req.url.split("?")[0]).replace(/^\//, ""));
    if (fs.existsSync(p) && fs.statSync(p).isFile()) {
      res.writeHead(200, { "content-type": p.endsWith(".html") ? "text/html; charset=utf-8" : "application/octet-stream" });
      res.end(fs.readFileSync(p));
    } else { res.writeHead(404); res.end(); }
  }).listen(0);
  const browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage({ viewport: { width: 1280, height: 960 } });
  await page.goto("http://127.0.0.1:" + server.address().port + "/" + HTML);
  const fr = page;
  await fr.waitForFunction(() => window.__captureThumb, null, { timeout: 60000 });
  const state = () => fr.evaluate(() => {
    const m = document.querySelector('.motion-btn.active');
    const d = document.querySelector('.dir-btn.active');
    return { animId: m ? (m.dataset.testid || '').replace('anim-type-', '') : null, dirTxt: d ? d.textContent.trim() : null };
  });
  const southTxt = (await state()).dirTxt;

  // 队列加两个动作
  await fr.click('[data-testid="anim-type-breathing-idle"]');
  await fr.click('[data-testid="batch-add"]');
  await fr.click('[data-testid="anim-type-drinking"]');
  await fr.click('[data-testid="batch-add"]');

  // 点击队列第 1 项 → 切回 breathing-idle + 高亮
  await fr.locator(".batch-item:not(.batch-add)").nth(0).click();
  let s = await state();
  ok(s.animId === "breathing-idle" && s.dirTxt === southTxt, "点击队列项 1 切换到 breathing-idle/south", JSON.stringify(s));
  let onIdx = await fr.evaluate(() => {
    const els = [...document.querySelectorAll(".batch-item:not(.batch-add)")];
    return els.findIndex(e => e.classList.contains("on"));
  });
  ok(onIdx === 0, "高亮在第 1 项", "idx=" + onIdx);

  // 点击队列第 2 项 → 切到 drinking + 高亮移动
  await fr.locator(".batch-item:not(.batch-add)").nth(1).click();
  s = await state();
  ok(s.animId === "drinking", "点击队列项 2 切换到 drinking", JSON.stringify(s));
  onIdx = await fr.evaluate(() => [...document.querySelectorAll(".batch-item:not(.batch-add)")].findIndex(e => e.classList.contains("on")));
  ok(onIdx === 1, "高亮移到第 2 项", "idx=" + onIdx);

  // 方向记忆：把当前 drinking 切到 east，再点队列里的 drinking(south) → 恢复 south
  await fr.click(".dir-btn.active ? .dir-btn:nth-child(3) : .dir-btn:nth-child(3)");
  s = await state();
  ok(s.dirTxt !== southTxt, "方向切到 east", JSON.stringify(s));
  await fr.locator(".batch-item:not(.batch-add)").nth(1).click();
  s = await state();
  ok(s.animId === "drinking" && s.dirTxt === southTxt, "点队列项恢复加入时的 south", JSON.stringify(s));

  // 左侧列表点非队列动作 → 队列高亮清空（loadAnim→renderBatchBar 同步）
  await fr.click('[data-testid="anim-type-cross-punch"]');
  const anyOn = await fr.evaluate(() => document.querySelectorAll(".batch-item.on").length);
  ok(anyOn === 0, "切到非队列动作时高亮清空", "on=" + anyOn);

  // × 删除仍工作
  const cnt0 = await fr.locator(".batch-item:not(.batch-add)").count();
  await fr.locator('[data-testid="batch-remove"]').first().hover();
  await fr.locator('[data-testid="batch-remove"]').first().click();
  const cnt1 = await fr.locator(".batch-item:not(.batch-add)").count();
  ok(cnt1 === cnt0 - 1, "× 删除仍生效", cnt0 + "→" + cnt1);

  // 队列缩略图 title 提示
  const tip = await fr.locator(".batch-item:not(.batch-add)").first().getAttribute("title");
  ok(/点击切换到该动作/.test(tip || ""), "title 含点击提示", tip);

  await browser.close(); server.close();
  console.log("\n结果： " + passed + " 通过, " + failed + " 失败");
  process.exit(failed ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
