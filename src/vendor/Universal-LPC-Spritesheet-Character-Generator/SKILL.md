---
name: lpc-ai-skeleton-outfit
description: >-
  使用 LibTV CLI（General Image 3 / nebula-3）为角色工坊开发新骨架（含 8 方向自定义骨架）与独立可叠穿换装部件（服装/发型/帽子）的完整指南。
  涵盖：LPC 原版 4 方向换装扩展、从 3 方向（6×9）参考图反推 8 方向光头素体、基于幽灵素体批量生成多槽位×多动作（walk/run/idle）独立透明底部件、
  跨动作外观锁定、像素级 64×64 还原、常见穿帮与偏移 QA 校准、以及通过静态 ES Module 注册到工坊 UI（index.html）的全流程。
---

# LPC / 自定义 8 方向骨架与 AI 换装开发指南

本目录（`src/vendor/Universal-LPC-Spritesheet-Character-Generator/`）已集成两套基于 **LibTV CLI + `General Image 3` (`nebula-3`)** 的像素纸娃娃生产管线：

| 管线 | 适用场景 | 核心脚本 | 产物与注册位置 |
| --- | --- | --- | --- |
| **管线 A：LPC 原版 4 向加衣服** | 在原版 LPC 骨架（`male/female/teen/child/pregnant`）上新增可穿戴单品 | `tools/gen-outfit.py` | PNG → `data/lpc-spritesheets/<cat>/ai_custom/<id>/<bodyType>/`<br>清单 → `assets/custom-items.js` + `data/lpc-spritesheets/custom-items.json` |
| **管线 B：自定义 8 向骨架 + 全套装饰** | 从自定义画风精灵图反推新骨架（如 HD-2D Q 版 8 方向），并批量生成多槽位（`outfit/hair/hat`）× 多动作（`walk/run/idle`）独立部件 | `tools/gen-skeleton-8dir.py`<br>`tools/gen-8dir-part.py` | PNG → `data/lpc-spritesheets/custom_skeletons/<skelId>/<slot>/<partId>/<anim>.png`<br>清单 → `assets/custom-skeletons.js` + `data/lpc-spritesheets/custom_skeletons/manifest.json` |

---

## 前置条件

1. **`libtv` CLI 已登录**（`libtv account info` 可查），推荐复用专用画布 UUID：`25d864d933024411926b7583b0cbc29c`（或 `libtv project create "<名称>"` 新建）。
2. **Python 3.8+**，安装 `Pillow` 与 `numpy`。
3. **默认网格规范**：单元格严格 **`64×64` RGBA 透明底**；8 方向顺时针行序固定为：
   `0: 下 S` · `1: 左下 SW` · `2: 左 W` · `3: 左上 NW` · `4: 上 N` · `5: 右上 NE` · `6: 右 E` · `7: 右下 SE`（右侧 3 个方向由左侧 3 个方向程序镜像补齐，省 37.5% 成本且绝对对称）。

---

## 管线 B：开发全新 8 方向骨架 + 独立装饰（推荐主力流程）

### 第一步：构建 8 方向光头标准素体（`gen-skeleton-8dir.py`）

准备一张 `384×576`（`6列×9行`，`64×64`/格，每动作 3 行：下/左/上，依次为 `run / walk / idle`）的参考角色精灵表，分 3 步执行（建议分步肉眼验收）：

```bash
# 1. 反推 3 方向光头标准素体（2:3，2K，HIGH）
python3 src/vendor/Universal-LPC-Spritesheet-Character-Generator/tools/gen-skeleton-8dir.py base3 \
  --id <new_skel_id> \
  --src <path/to/384x576_ref.png> \
  --project 25d864d933024411926b7583b0cbc29c \
  --resolution 2K --thinking HIGH

# 验收：检查 data/lpc-spritesheets/_ai_work/skel_<new_skel_id>/base3_6x9_4x.png

# 2. 以 3 方向素体为参考，补全 2 个 45° 斜向（SW 左下 / NW 左上，1:1 6×6，2K，HIGH）
python3 src/vendor/Universal-LPC-Spritesheet-Character-Generator/tools/gen-skeleton-8dir.py diag2 \
  --id <new_skel_id> \
  --project 25d864d933024411926b7583b0cbc29c \
  --resolution 2K --thinking HIGH

# 验收：检查 diag2_<new_skel_id>_raw.png，确认 6 行朝向（如某行画成镜像朝向，记下行号 0~5）

# 3. 高度归一化 + 脚底基线对齐 + 镜像合成 8 方向（384×512 × 3 动作）
python3 src/vendor/Universal-LPC-Spritesheet-Character-Generator/tools/gen-skeleton-8dir.py assemble \
  --id <new_skel_id> \
  --flip-diag-rows ""   # 若第 1 行画反则传 "1"
```

产物落盘至 `data/lpc-spritesheets/custom_skeletons/<new_skel_id>/body/{walk,run,idle}.png`，并在 `_ai_work/skel_<new_skel_id>/` 生成 `qa_8dir_*_dark.png` 供肉眼检查。

---

### 第二步：批量生成 8 方向独立换装部件（`gen-8dir-part.py`）

**核心策略：先生成 `walk`，再补齐 `run` 与 `idle`。**
当 `--anim` 不为 `walk` 且同部件已存在 `walk.png` 时，脚本会**自动把 `walk.png` 作为第二参考图**（`--style-ref`）传给 `General Image 3`，锁定三个动作之间的服装款式、配色与细节 100% 一致。

```bash
# 1. 在 tools/gen-8dir-part.py 的 KNOWN_NAMES 中登记中文显示名（可选）

# 2. 先生成 walk（5 方向 6×5 幽灵素体引导 → 镜像成 8 方向 6×8）
python3 src/vendor/Universal-LPC-Spritesheet-Character-Generator/tools/gen-8dir-part.py generate \
  --skeleton <new_skel_id> \
  --slot outfit \          # 可选：outfit | hair | hat
  --id knight_plate \
  --anim walk \
  --desc "银白色中世纪骑士胸甲与圆润肩甲，深蓝色金边战裙下摆，深棕色皮革腰带，银色铁靴" \
  --thinking HIGH

# 3. 补齐 run 与 idle（自动以 walk.png 锁定风格；批量并发时加 --no-sync 避免写清单竞态）
python3 src/vendor/Universal-LPC-Spritesheet-Character-Generator/tools/gen-8dir-part.py generate \
  --skeleton <new_skel_id> --slot outfit --id knight_plate --anim run --desc "..." --thinking MEDIUM --no-sync

python3 src/vendor/Universal-LPC-Spritesheet-Character-Generator/tools/gen-8dir-part.py generate \
  --skeleton <new_skel_id> --slot outfit --id knight_plate --anim idle --desc "..." --thinking MEDIUM --no-sync

# 4. 全部生成完毕后统一同步清单（同时更新 manifest.json 与 assets/custom-skeletons.js）
python3 src/vendor/Universal-LPC-Spritesheet-Character-Generator/tools/gen-8dir-part.py sync-manifest
```

> **并发建议**：批量生成时控制 **`max_workers=3`**（并发过高容易触发 `libtv upload` 瞬时 `fetch failed`，脚本已内置 3 次退避重试）。

### 第三步：离线拼装验收（可选）

```bash
python3 src/vendor/Universal-LPC-Spritesheet-Character-Generator/tools/gen-8dir-part.py compose \
  --skeleton <new_skel_id> --anim walk \
  --layers "outfit:knight_plate,hair:blonde_ponytail,hat:knight_circlet" \
  --out-name knight_combo
```

---

## 管线 A：为 LPC 原版 4 方向骨架新增服装（`gen-outfit.py`）

以现有同部位 LPC 部件（默认 `longsleeve`）的 `idle (2×4)` + `walk (9×4)` 打包为 `6×8`（`3:4`，每 2 行单一朝向）模板图，单次调用生成并恢复 `64×64` RGBA：

```bash
python3 src/vendor/Universal-LPC-Spritesheet-Character-Generator/tools/gen-outfit.py all \
  --id crimson_noble_coat \
  --name "Crimson Noble Coat (AI)" \
  --body-type male \
  --template-dir data/lpc-spritesheets/torso/clothes/longsleeve/longsleeve/male \
  --desc "中世纪暗红色镶金边贵族长袖外套，高领口带金色滚边，前襟金色双排扣与深棕色腰带" \
  --project 25d864d933024411926b7583b0cbc29c \
  --mirror-lr
```

* 更换骨架（`female` / `teen` / `pregnant` / `child`）时，同步切换 `--body-type` 与对应的 `--template-dir`。
* 产物自动登记进 `assets/custom-items.js`，刷新工坊后出现在 **「上衣 → AI 生成」**。

---

## 必查 QA 清单与实战避坑指南

每次新开发骨架或批量生成部件后，按以下 7 项快速检查，几乎覆盖 99% 的像素纸娃娃问题：

1. **宿主 `/data/file` 不放行 `.json`（必须同步 `.js` 模块）**
   * Flow Spaces 宿主 `/api/mini-apps/{id}/data/file` 仅放行 `.png` 等媒体 MIME，直接 `fetch('.../manifest.json')` 会失败。
   * 每次增删骨架/部件必须跑 `sync-manifest`，确保同步生成 **`assets/custom-skeletons.js`**（或 `assets/custom-items.js`），由 `index.html` 静态 `import`。刷新验证时记得 **`Cmd + Shift + R` 强制清图片缓存**。
2. **斜向 45° 朝向翻转与身高偏差**
   * `diag2` 偶发把某一斜向行画成水平镜像，或人物比 3 方向略高 3–4 px。`assemble` 已内置等比身高归一化与脚底基线对齐，如某行画反传入 `--flip-diag-rows <行号>` 即可。
3. **相邻行鞋尖溢出（Row-Edge Bleed）**
   * 服装切格时上一行鞋尖可能溢到下一行 `y=0..18`。`gen-8dir-part.py` 后处理已内置孤立边缘连通块清理；若肉眼仍见漂浮碎块，可调严 `cy1 < 22` 阈值重清。
4. **发型侧脸封闭白洞**
   * 刘海与脸颊闭合时，外部 BFS 抠不到脸部白块。`gen-8dir-part.py` 已对 `slot == "hair"` 自动启用 `punch_white_holes=True` 清掉封闭近白像素（纯白/银白发需留意高光像素是否被误抠）。
5. **`run` / `idle` 帽子与发型垂直偏移 & 待机抖动**
   * 以 `walk.png` 作为风格参考生成 `run` / `idle` 时，帽子或高马尾可能整体压低（遮眼/压肩）或带上走路的上下弹跳节奏。
   * **标准校准法**：对每个方向 `r`，先算 `walk.png` 相对 `body/walk.png` 头顶的中位偏移 `std_off = median(part_walk_top - body_walk_top)`，再把 `run.png` / `idle.png` 每格顶部精准平移到 `body_<anim>_top + std_off`（`idle` 呼吸限幅 `±1px` 围绕中位头顶）。
6. **戴全包帽时高马尾穿帮（自动帽檐遮罩）**
   * 无需手绘遮罩图：`sync-manifest` 会自动给全包帽写入 `clipsHairAboveBrim: true`（含 `circlet / crown / tiara / headband / ribbon / hairpin` 的开放头饰设为 `false`）。
   * `index.html` 中的 `clipHairByHat()` 会按每格帽檐最宽行 `brimY` 自动裁掉帽檐以上的头发像素，预览与导出全自动生效。
7. **单帧帽尖/配饰方向画反**
   * 特别留意 **行 3（NW）** 6 帧中的最后一帧（col 5），容易偶发画反并被镜像带入 **行 5（NE）**。发现后直接对行 3 该格做水平翻转并重新镜像到行 5 对应格即可，无需重绘。

---

## 目录与关键文件速查

```text
src/vendor/Universal-LPC-Spritesheet-Character-Generator/
├── index.html                  # 工坊主页面（顶栏套组切换、8方向预览、自动帽檐遮罩、导出）
├── SKILL.md                    # 本文档
├── assets/
│   ├── custom-skeletons.js     # 自定义 8 方向骨架与部件静态注册表（自动生成）
│   └── custom-items.js         # LPC 原版自定义 AI 部件注册表（自动生成）
└── tools/
    ├── gen-skeleton-8dir.py    # 8 方向光头素体反推与合成脚本
    ├── gen-8dir-part.py        # 8 方向独立部件生成、拼装与 manifest 同步脚本
    └── gen-outfit.py           # LPC 原版 4 方向换装生成脚本

data/lpc-spritesheets/
├── custom_skeletons/
│   ├── manifest.json
│   └── <skeleton_id>/
│       ├── body/{walk,run,idle}.png
│       ├── outfit/<part_id>/{walk,run,idle}.png
│       ├── hair/<part_id>/{walk,run,idle}.png
│       └── hat/<part_id>/{walk,run,idle}.png
└── _ai_work/                   # 中间模板、原始 2K 图与 QA 验收图（不进安装包）
```
