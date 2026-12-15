#!/usr/bin/env python3
"""
8-Direction Modular Wearable Part Generator & Compositor (via LibTV General Image 3).

Generates standalone 8-direction wearable parts (outfit / hair / hat / etc.) aligned to a
custom 8-direction base skeleton (e.g. `hd2d_chibi_8dir`), then composites multiple parts
together by zPos to verify paper-doll layering.

Layout:
  - Uses the first 5 directions of the base skeleton (S, SW, W, NW, N) -> 6 cols x 5 rows (30 frames).
  - Native 5-dir grid: 384x320 -> 4x upscaled ghost guide: 1536x1280 (ratio 6:5, generated at LibTV 5:4).
  - Post-process recovers crisp 1x 64x64 RGBA for each of the 5 directions, then mirrors
    (NW -> NE, W -> E, SW -> SE) to produce a full 8-direction 384x512 RGBA sheet.
"""

import argparse
import json
import subprocess
import sys
import urllib.request
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image

REPO_ROOT = Path(__file__).resolve().parents[4]
LPC_DATA_DIR = REPO_ROOT / "data" / "lpc-spritesheets"
CELL = 64
SCALE = 4


def run_cmd(cmd, retries=3):
    import time
    last_err = None
    for attempt in range(1, retries + 1):
        p = subprocess.run(cmd, capture_output=True, text=True)
        if p.returncode == 0:
            return p.stdout.strip()
        last_err = (p.returncode, p.stdout, p.stderr)
        sys.stderr.write(f"[WARN] Command attempt {attempt}/{retries} failed ({p.returncode}): {' '.join(cmd)}\n")
        if p.stderr:
            sys.stderr.write(f"STDERR: {p.stderr.strip()}\n")
        if attempt < retries:
            time.sleep(2 * attempt)
    rc, out, err = last_err
    sys.stderr.write(f"[ERROR] Command failed permanently ({rc}): {' '.join(cmd)}\n")
    raise RuntimeError(f"Command failed: {' '.join(cmd)}")


def extract_image_url(obj):
    if isinstance(obj, dict):
        data = obj.get("data")
        if isinstance(data, dict):
            u = data.get("url")
            if isinstance(u, list) and u and isinstance(u[0], str) and u[0].startswith("http"):
                return u[0]
            if isinstance(u, str) and u.startswith("http"):
                return u
    return None


def border_flood_remove_white(rgb, white_thresh=232, sat_thresh=26):
    h, w, _ = rgb.shape
    r = rgb[:, :, 0].astype(np.int16)
    g = rgb[:, :, 1].astype(np.int16)
    b = rgb[:, :, 2].astype(np.int16)
    mx = np.maximum(np.maximum(r, g), b)
    mn = np.minimum(np.minimum(r, g), b)
    is_bg_cand = (mn >= white_thresh) & ((mx - mn) <= sat_thresh)

    bg = np.zeros((h, w), dtype=bool)
    q = deque()
    for x in range(w):
        if is_bg_cand[0, x]:
            bg[0, x] = True
            q.append((0, x))
        if is_bg_cand[h - 1, x] and not bg[h - 1, x]:
            bg[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if is_bg_cand[y, 0] and not bg[y, 0]:
            bg[y, 0] = True
            q.append((y, 0))
        if is_bg_cand[y, w - 1] and not bg[y, w - 1]:
            bg[y, w - 1] = True
            q.append((y, w - 1))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not bg[ny, nx] and is_bg_cand[ny, nx]:
                bg[ny, nx] = True
                q.append((ny, nx))
    return bg


def downsample_cell_perfect_pixel(cell_rgb, bg_mask, target_size=64, punch_white_holes=False, slot="outfit"):
    h, w, _ = cell_rgb.shape
    step_x = w / target_size
    step_y = h / target_size

    best_dx, best_dy = 0.0, 0.0
    best_score = float("inf")
    fg_f = ~bg_mask
    rgb_f = cell_rgb.astype(np.float32)

    for dy in (-0.3, -0.15, 0.0, 0.15, 0.3):
        for dx in (-0.3, -0.15, 0.0, 0.15, 0.3):
            ys = np.clip((np.arange(target_size) + 0.5 + dy) * step_y, 1, h - 2).astype(int)
            xs = np.clip((np.arange(target_size) + 0.5 + dx) * step_x, 1, w - 2).astype(int)
            y1 = np.clip((np.arange(target_size) + 0.35 + dy) * step_y, 0, h - 1).astype(int)
            x1 = np.clip((np.arange(target_size) + 0.35 + dx) * step_x, 0, w - 1).astype(int)
            y2 = np.clip((np.arange(target_size) + 0.65 + dy) * step_y, 0, h - 1).astype(int)
            x2 = np.clip((np.arange(target_size) + 0.65 + dx) * step_x, 0, w - 1).astype(int)
            m = fg_f[np.ix_(ys, xs)]
            if m.sum() < 6:
                continue
            diff = np.abs(rgb_f[np.ix_(y1, x1)] - rgb_f[np.ix_(y2, x2)]).mean(axis=2)
            score = float(diff[m].mean())
            if score < best_score:
                best_score = score
                best_dx, best_dy = dx, dy

    out = np.zeros((target_size, target_size, 4), dtype=np.uint8)
    for gy in range(target_size):
        y0 = max(0, min(h - 1, int(round((gy + 0.22 + best_dy) * step_y))))
        y1 = max(y0 + 1, min(h, int(round((gy + 0.78 + best_dy) * step_y))))
        for gx in range(target_size):
            x0 = max(0, min(w - 1, int(round((gx + 0.22 + best_dx) * step_x))))
            x1 = max(x0 + 1, min(w, int(round((gx + 0.78 + best_dx) * step_x))))
            patch_fg = fg_f[y0:y1, x0:x1]
            if patch_fg.mean() < 0.5:
                continue
            patch_rgb = cell_rgb[y0:y1, x0:x1][patch_fg]
            med = np.median(patch_rgb, axis=0)
            dists = np.abs(patch_rgb.astype(np.float32) - med).sum(axis=1)
            out[gy, gx, :3] = patch_rgb[int(np.argmin(dists))]
            out[gy, gx, 3] = 255

    # Remove tiny noise blobs (< 3 px)
    visited = np.zeros((target_size, target_size), dtype=bool)
    alpha = out[:, :, 3] > 0
    for y in range(target_size):
        for x in range(target_size):
            if alpha[y, x] and not visited[y, x]:
                comp = []
                q = deque([(y, x)])
                visited[y, x] = True
                while q:
                    cy, cx = q.popleft()
                    comp.append((cy, cx))
                    for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                        if 0 <= ny < target_size and 0 <= nx < target_size and alpha[ny, nx] and not visited[ny, nx]:
                            visited[ny, nx] = True
                            q.append((ny, nx))
                if len(comp) < 3:
                    for cy, cx in comp:
                        out[cy, cx] = (0, 0, 0, 0)

    # Defringe outer bright neutral halo pixels
    alpha = out[:, :, 3] > 0
    for y in range(target_size):
        for x in range(target_size):
            if not alpha[y, x]:
                continue
            is_edge = any(
                ny < 0 or ny >= target_size or nx < 0 or nx >= target_size or not alpha[ny, nx]
                for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1))
            )
            if is_edge:
                r, g, b = int(out[y, x, 0]), int(out[y, x, 1]), int(out[y, x, 2])
                if min(r, g, b) >= 205 and (max(r, g, b) - min(r, g, b)) <= 26:
                    out[y, x] = (0, 0, 0, 0)

    # For hair without pure-white interior elements, also punch out trapped pure-white face pockets
    if punch_white_holes:
        r = out[:, :, 0].astype(np.int16)
        g = out[:, :, 1].astype(np.int16)
        b = out[:, :, 2].astype(np.int16)
        mx = np.maximum(np.maximum(r, g), b)
        mn = np.minimum(np.minimum(r, g), b)
        white_hole = (out[:, :, 3] > 0) & (mn >= 235) & ((mx - mn) <= 22)
        out[white_hole] = (0, 0, 0, 0)

    # Clean disconnected cell-edge bleed from adjacent rows (e.g. boots from row above leaking into y=0..18)
    alpha = out[:, :, 3] > 0
    if alpha.any():
        visited = np.zeros((target_size, target_size), dtype=bool)
        comps = []
        for y in range(target_size):
            for x in range(target_size):
                if alpha[y, x] and not visited[y, x]:
                    comp = []
                    q = deque([(y, x)])
                    visited[y, x] = True
                    while q:
                        cy, cx = q.popleft()
                        comp.append((cy, cx))
                        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                            if 0 <= ny < target_size and 0 <= nx < target_size and alpha[ny, nx] and not visited[ny, nx]:
                                visited[ny, nx] = True
                                q.append((ny, nx))
                    comps.append(comp)
        if len(comps) > 1:
            comps.sort(key=len, reverse=True)
            main_y0 = min(p[0] for p in comps[0])
            for comp in comps[1:]:
                ys = [p[0] for p in comp]
                cy0, cy1 = min(ys), max(ys)
                if (cy0 <= 2 and cy1 < main_y0 - 3) or (slot == "outfit" and cy1 < 22) or (slot in ("hair", "hat") and cy0 > 52):
                    for cy, cx in comp:
                        out[cy, cx] = (0, 0, 0, 0)

    return out


def make_ghost_guide_5dir(body_sheet_path, out_path, opacity=0.22):
    """
    Create a 6x5 (384x320 -> 4x = 1536x1280) faint light-gray ghost silhouette guide from
    rows 0..4 (S, SW, W, NW, N) of the 8-dir base body sheet.
    """
    body = Image.open(body_sheet_path).convert("RGBA")
    crop_5 = body.crop((0, 0, 6 * CELL, 5 * CELL))
    arr = np.array(crop_5).astype(np.float32)

    # Convert body to soft desaturated light-blue-gray ghost at low opacity on pure white
    alpha = (arr[:, :, 3:4] / 255.0) * opacity
    gray = (0.3 * arr[:, :, 0:1] + 0.59 * arr[:, :, 1:2] + 0.11 * arr[:, :, 2:3])
    ghost_col = np.concatenate([gray * 0.85, gray * 0.90, np.minimum(255.0, gray * 1.05)], axis=2)
    comp = ghost_col * alpha + 255.0 * (1.0 - alpha)
    guide_1x = Image.fromarray(np.clip(comp, 0, 255).astype(np.uint8), mode="RGB")
    guide_4x = guide_1x.resize((guide_1x.width * SCALE, guide_1x.height * SCALE), Image.Resampling.NEAREST)
    guide_4x.save(out_path)
    return out_path


SLOT_RULES = {
    "outfit": (
        "只绘制穿在素体躯干与四肢上的【孤立像素服装部件本身】（包含上衣、腰带、下装/裙摆/短靴等服装主体），"
        "彻底擦除所有淡灰素体轮廓，绝对不要画头部、脸部、头发、耳朵、脖子、裸露手掌或任何人体皮肤，"
        "领口、袖口处保持自然留空；服装大小与摆动必须严丝合缝套在淡灰素体的躯干与迈腿位置上。"
    ),
    "hair": (
        "只绘制戴在素体头部的【孤立像素发型部件本身】，"
        "彻底擦除所有淡灰素体轮廓，绝对不要画脸部、眼睛、五官、裸露皮肤、脖子、身体、衣服或四肢，"
        "正面/斜前/侧面朝向时脸部区域保持纯白留空（只保留额前刘海与两侧/脑后头发），背面/斜后朝向时完整覆盖后脑勺。"
    ),
    "hat": (
        "只绘制戴在素体头顶的【孤立像素帽子/头饰部件本身】，"
        "彻底擦除所有淡灰素体轮廓，绝对不要画头发、脸部、眼睛、耳朵、身体、衣服或任何人体部位，"
        "帽檐下方保持纯白留空，大小与角度严丝合缝贴合每一格的头顶位置与朝向。"
    ),
}


def make_style_ref_5dir(part_sheet_path, out_path):
    """Render an existing 8-dir part PNG's first 5 rows (S, SW, W, NW, N) onto pure white at 4x as style ref."""
    im = Image.open(part_sheet_path).convert("RGBA")
    crop_5 = im.crop((0, 0, 6 * CELL, 5 * CELL))
    bg = Image.new("RGBA", crop_5.size, (255, 255, 255, 255))
    bg.alpha_composite(crop_5)
    bg.convert("RGB").resize((crop_5.width * SCALE, crop_5.height * SCALE), Image.Resampling.NEAREST).save(out_path)
    return out_path


def cmd_generate(args):
    skel_body = LPC_DATA_DIR / "custom_skeletons" / args.skeleton / "body" / f"{args.anim}.png"
    if not skel_body.exists():
        raise FileNotFoundError(f"Skeleton body not found: {skel_body}")

    work_dir = Path(args.work_dir)
    work_dir.mkdir(parents=True, exist_ok=True)
    guide_path = work_dir / f"ghost_5dir_{args.anim}_4x.png"
    make_ghost_guide_5dir(skel_body, guide_path)

    # Auto-detect existing walk.png of the same part as cross-animation style reference
    style_ref_src = None
    if getattr(args, "style_ref", None):
        style_ref_src = Path(args.style_ref)
    elif args.anim != "walk":
        cand = LPC_DATA_DIR / "custom_skeletons" / args.skeleton / args.slot / args.id / "walk.png"
        if cand.exists():
            style_ref_src = cand

    tag = args.run_tag or f"{args.slot}_{args.id}_{args.anim}"
    up_out = run_cmd(["libtv", "upload", f"g_{tag}", "-p", args.project, "-f", str(guide_path)])
    ref_key = json.loads(up_out).get("nodeKey")
    sys.stderr.write(f"[part] Uploaded ghost guide -> {ref_key}\n")

    style_key = None
    if style_ref_src and style_ref_src.exists():
        style_4x = work_dir / f"style_ref_5dir_{args.anim}_4x.png"
        make_style_ref_5dir(style_ref_src, style_4x)
        up_s = run_cmd(["libtv", "upload", f"s_{tag}", "-p", args.project, "-f", str(style_4x)])
        style_key = json.loads(up_s).get("nodeKey")
        sys.stderr.write(f"[part] Uploaded style ref ({style_ref_src.name}) -> {style_key}\n")

    slot_rule = SLOT_RULES.get(args.slot, SLOT_RULES["outfit"])
    anim_zh = {"walk": "行走（Walk）", "run": "奔跑（Run）", "idle": "待机呼吸（Idle）"}.get(args.anim, args.anim)
    if style_key:
        prompt = (
            f"严格参考 {{{{Node {ref_key}}}}} 的 6列×5行 像素网格排布（30格，淡灰幽灵素体为【{anim_zh}】动作的精确位置、比例与动态姿态锚点），"
            f"并 100% 沿用 {{{{Node {style_key}}}}} 中同一件部件的款式、配色、花纹、阴影明暗与像素细节（{args.desc}），"
            f"将其重绘为适配【{anim_zh}】动作的可叠穿纸娃娃部件。"
            f"核心硬性约束："
            f"1. 部件外观、颜色、配饰必须与 {{{{Node {style_key}}}}} 保持完全一致，绝不改变款式或配色；"
            f"2. 每一格中部件的中心位置、大小与动态摆动必须与 {{{{Node {ref_key}}}}} 的淡灰素体逐格 100% 像素级对齐；"
            f"3. 5行朝向严格对应：第1行正面朝下(S)、第2行斜前左45°(SW)、第3行朝左(W)、第4行斜后左45°(NW)、第5行背面朝上(N)；"
            f"4. {slot_rule}"
            f"5. 经典 HD-2D 16-bit 像素艺术风格，清晰 1px 深棕色/深色外轮廓线，无抗锯齿模糊，无文字，无网格线，无地面投影，背景必须是绝对纯白 #FFFFFF。"
        )
    else:
        prompt = (
            f"严格参考 {{{{Node {ref_key}}}}} 的 6列×5行 像素网格排布（30格，淡灰幽灵素体仅为位置、比例与姿态锚点），"
            f"为这个 HD-2D Q版像素角色绘制一套全新的可叠穿纸娃娃部件：{args.desc}。"
            f"核心硬性约束："
            f"1. 每一格中部件的中心位置、比例大小、动态摆动必须与淡灰素体逐格 100% 像素级对齐；"
            f"2. 5行朝向严格对应：第1行正面朝下(S)、第2行斜前左45°(SW)、第3行朝左(W)、第4行斜后左45°(NW)、第5行背面朝上(N)；"
            f"3. {slot_rule}"
            f"4. 经典 HD-2D 16-bit 像素艺术风格，清晰 1px 深棕色/深色外轮廓线，色彩饱和度克制耐看，无抗锯齿模糊，无文字，无网格线，无地面投影，背景必须是绝对纯白 #FFFFFF。"
        )

    gen_name = f"p_{tag}"
    cmd = [
        "libtv", "node", "create", gen_name,
        "-p", args.project,
        "-t", "image",
        "--left", ref_key,
    ]
    if style_key:
        cmd += ["--left", style_key]
    cmd += [
        "-s", "model=General Image 3",
        "-s", "modeType=image2image",
        "-s", f"resolution={args.resolution}",
        "-s", "ratio=5:4",
        "-s", f"thinking={args.thinking}",
        "-s", "outputType=png",
        "--prompt", prompt,
        "--run",
    ]
    sys.stderr.write(f"[part] Running General Image 3 ({gen_name}, {args.resolution}, 5:4, thinking={args.thinking})...\n")
    gen_out = run_cmd(cmd)
    (work_dir / f"{gen_name}_result.json").write_text(gen_out)

    lines = [ln.strip() for ln in gen_out.splitlines() if ln.strip()]
    parsed = json.loads(lines[-1]) if lines else {}
    img_url = extract_image_url(parsed)
    if not img_url:
        node_out = run_cmd(["libtv", "node", gen_name, "-p", args.project])
        img_url = extract_image_url(json.loads(node_out))
    if not img_url:
        raise RuntimeError(f"No output URL found for {gen_name}")

    raw_path = work_dir / f"raw_{args.anim}.png"
    urllib.request.urlretrieve(img_url, raw_path)

    # Post-process immediately into 8-dir RGBA sheet
    postprocess_part(args, raw_path, skel_body, work_dir)


def postprocess_part(args, raw_path, skel_body, work_dir):
    raw_rgb = np.array(Image.open(raw_path).convert("RGB"))
    rh, rw, _ = raw_rgb.shape
    cw, ch = rw / 6.0, rh / 5.0

    sheet_8 = Image.new("RGBA", (6 * CELL, 8 * CELL), (0, 0, 0, 0))
    rows_5 = {}
    for r in range(5):
        cells = []
        for c in range(6):
            y0, y1 = int(round(r * ch)), int(round((r + 1) * ch))
            x0, x1 = int(round(c * cw)), int(round((c + 1) * cw))
            cell_rgb = raw_rgb[y0:y1, x0:x1]
            bg = border_flood_remove_white(cell_rgb, white_thresh=args.white_thresh, sat_thresh=args.sat_thresh)
            px64 = downsample_cell_perfect_pixel(cell_rgb, bg, target_size=CELL, punch_white_holes=(args.slot == "hair"), slot=args.slot)
            cells.append(Image.fromarray(px64, mode="RGBA"))
        rows_5[r] = cells

    # Assemble 8 rows: 0:S, 1:SW, 2:W, 3:NW, 4:N, 5:NE(flip NW), 6:E(flip W), 7:SE(flip SW)
    rows_8 = {
        0: rows_5[0],
        1: rows_5[1],
        2: rows_5[2],
        3: rows_5[3],
        4: rows_5[4],
        5: [c.transpose(Image.Transpose.FLIP_LEFT_RIGHT) for c in rows_5[3]],
        6: [c.transpose(Image.Transpose.FLIP_LEFT_RIGHT) for c in rows_5[2]],
        7: [c.transpose(Image.Transpose.FLIP_LEFT_RIGHT) for c in rows_5[1]],
    }
    for r in range(8):
        for c in range(6):
            sheet_8.paste(rows_8[r][c], (c * CELL, r * CELL))

    out_dir = LPC_DATA_DIR / "custom_skeletons" / args.skeleton / args.slot / args.id
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / f"{args.anim}.png"
    sheet_8.save(out_path)

    # Preview worn on skeleton body
    body_img = Image.open(skel_body).convert("RGBA")
    comp = Image.new("RGBA", body_img.size, (0, 0, 0, 0))
    comp.alpha_composite(body_img)
    comp.alpha_composite(sheet_8)
    w, h = body_img.size
    panel = Image.new("RGBA", (w * 2 + 8, h), (24, 28, 43, 255))
    panel.alpha_composite(comp, (0, 0))
    panel.alpha_composite(sheet_8, (w + 8, 0))
    qa_path = work_dir / f"qa_{args.anim}_dark.png"
    panel.convert("RGB").resize((panel.width * 2, panel.height * 2), Image.Resampling.NEAREST).save(qa_path)

    print(json.dumps({
        "step": "part_done",
        "slot": args.slot,
        "id": args.id,
        "anim": args.anim,
        "out_png": str(out_path),
        "qa_dark": str(qa_path),
    }, ensure_ascii=False))
    if not getattr(args, "no_sync", False):
        sync_skeletons_manifest()


SLOT_ZPOS = {"body": 10, "outfit": 35, "hair": 120, "hat": 130}
KNOWN_NAMES = {
    "hd2d_chibi_8dir": "HD-2D Q版 (8向)",
    "ranger_tunic": "游侠旅行外套 (AI)",
    "knight_plate": "银甲骑士板甲 (AI)",
    "arcane_robe": "星辰法师长袍 (AI)",
    "crimson_noble": "暗红贵族礼服 (AI)",
    "tavern_apron": "酒馆围裙裙装 (AI)",
    "chestnut_bob": "栗棕齐肩短发 (AI)",
    "silver_long": "银白柔顺长发 (AI)",
    "blonde_ponytail": "暖金干练马尾 (AI)",
    "adventurer_hat": "冒险者羽毛软帽 (AI)",
    "wizard_hat": "星蓝尖顶巫师帽 (AI)",
    "knight_circlet": "银蓝宝石头环 (AI)",
}


def sync_skeletons_manifest():
    """Scan data/lpc-spritesheets/custom_skeletons/* and write manifest.json for workshop UI."""
    root = LPC_DATA_DIR / "custom_skeletons"
    if not root.exists():
        return None
    skeletons = {}
    for skel_dir in sorted(p for p in root.iterdir() if p.is_dir()):
        body_dir = skel_dir / "body"
        if not body_dir.exists():
            continue
        body_anims = [p.stem for p in sorted(body_dir.glob("*.png"))]
        # Prefer walk, run, idle order
        order = ["walk", "run", "idle"]
        body_anims.sort(key=lambda a: (order.index(a) if a in order else 99, a))
        if not body_anims:
            continue

        sid = skel_dir.name
        items = {
            "body": {
                "name": "标准光头素体",
                "type_name": "body",
                "animations": body_anims,
                "path": ["body", "body"],
                "recolors": [],
            }
        }
        layers = {
            "body": {
                "layer_1": {
                    "zPos": SLOT_ZPOS["body"],
                    "default": f"custom_skeletons/{sid}/body/",
                }
            }
        }

        for slot_dir in sorted(p for p in skel_dir.iterdir() if p.is_dir() and p.name != "body"):
            slot = slot_dir.name
            zpos = SLOT_ZPOS.get(slot, 50)
            for part_dir in sorted(p for p in slot_dir.iterdir() if p.is_dir()):
                anims = [p.stem for p in sorted(part_dir.glob("*.png"))]
                if not anims:
                    continue
                pid = part_dir.name
                key = f"{slot}_{pid}"
                is_open_headwear = any(w in pid.lower() for w in ("circlet", "crown", "tiara", "headband", "ribbon", "hairpin"))
                items[key] = {
                    "name": KNOWN_NAMES.get(pid, pid.replace("_", " ").title() + " (AI)"),
                    "type_name": slot,
                    "animations": anims,
                    "path": [slot, key],
                    "recolors": [],
                    "aiGenerated": True,
                    **({"clipsHairAboveBrim": not is_open_headwear} if slot == "hat" else {}),
                }
                layers[key] = {
                    "layer_1": {
                        "zPos": zpos,
                        "default": f"custom_skeletons/{sid}/{slot}/{pid}/",
                    }
                }

        skeletons[sid] = {
            "name": KNOWN_NAMES.get(sid, sid),
            "directions": ["下 S", "左下 SW", "左 W", "左上 NW", "上 N", "右上 NE", "右 E", "右下 SE"],
            "frontRow": 0,
            "animations": body_anims,
            "items": items,
            "layers": layers,
        }

    manifest_obj = {"skeletons": skeletons}
    manifest_path = root / "manifest.json"
    manifest_path.write_text(json.dumps(manifest_obj, indent=2, ensure_ascii=False), encoding="utf-8")

    # Also write static ES module under vendor/assets/ so host /src/file/ serves it without /data/file JSON MIME restrictions
    assets_js = Path(__file__).resolve().parents[1] / "assets" / "custom-skeletons.js"
    assets_js.write_text(
        "// Auto-generated by tools/gen-8dir-part.py sync-manifest\n"
        f"export const CUSTOM_SKELETONS = {json.dumps(skeletons, indent=2, ensure_ascii=False)};\n",
        encoding="utf-8",
    )
    return manifest_path


def cmd_compose(args):
    skel_root = LPC_DATA_DIR / "custom_skeletons" / args.skeleton
    body_img = Image.open(skel_root / "body" / f"{args.anim}.png").convert("RGBA")
    w, h = body_img.size

    # Parse --layers like "outfit:blue_adventurer,hair:amber_wavy,hat:witch_hat"
    layers = [("body", body_img)]
    for spec in args.layers.split(","):
        spec = spec.strip()
        if not spec:
            continue
        slot, pid = spec.split(":", 1)
        p = skel_root / slot / pid / f"{args.anim}.png"
        if not p.exists():
            raise FileNotFoundError(f"Layer not found: {p}")
        layers.append((f"{slot}:{pid}", Image.open(p).convert("RGBA")))

    # Final composite
    final = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    for _, im in layers:
        final.alpha_composite(im)

    out_dir = LPC_DATA_DIR / "_ai_work" / f"skel_{args.skeleton}" / "composites"
    out_dir.mkdir(parents=True, exist_ok=True)
    final_path = out_dir / f"{args.out_name}_{args.anim}_1x.png"
    final.save(final_path)

    # Build progressive layering showcase (body | +outfit | +hair | +hat) side-by-side on dark bg
    stages = []
    cur = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    for label, im in layers:
        cur = cur.copy()
        cur.alpha_composite(im)
        stages.append((label, cur))

    gap = 8
    total_w = len(stages) * w + (len(stages) - 1) * gap
    showcase = Image.new("RGBA", (total_w, h), (24, 28, 43, 255))
    for idx, (_, st_img) in enumerate(stages):
        showcase.alpha_composite(st_img, (idx * (w + gap), 0))
    showcase_path = out_dir / f"{args.out_name}_{args.anim}_showcase_dark.png"
    showcase.convert("RGB").resize((showcase.width * 2, showcase.height * 2), Image.Resampling.NEAREST).save(showcase_path)

    # Also save 2x dark preview of final full 8-dir character alone
    final_dark = Image.new("RGBA", (w, h), (24, 28, 43, 255))
    final_dark.alpha_composite(final)
    final_dark_path = out_dir / f"{args.out_name}_{args.anim}_final_dark.png"
    final_dark.convert("RGB").resize((w * 2, h * 2), Image.Resampling.NEAREST).save(final_dark_path)

    print(json.dumps({
        "step": "compose",
        "final_1x": str(final_path),
        "final_dark": str(final_dark_path),
        "showcase_dark": str(showcase_path),
    }, ensure_ascii=False, indent=2))


def main():
    ap = argparse.ArgumentParser(description="Generate & composite 8-dir wearable parts")
    sub = ap.add_subparsers(dest="cmd", required=True)

    p_gen = sub.add_parser("generate")
    p_gen.add_argument("--skeleton", default="hd2d_chibi_8dir")
    p_gen.add_argument("--anim", default="walk")
    p_gen.add_argument("--slot", required=True, choices=["outfit", "hair", "hat"])
    p_gen.add_argument("--id", required=True)
    p_gen.add_argument("--desc", required=True)
    p_gen.add_argument("--project", default="25d864d933024411926b7583b0cbc29c")
    p_gen.add_argument("--resolution", default="2K", choices=["1K", "2K", "4K"])
    p_gen.add_argument("--thinking", default="HIGH", choices=["MINIMAL", "MEDIUM", "HIGH"])
    p_gen.add_argument("--run-tag", default=None)
    p_gen.add_argument("--work-dir", default=None)
    p_gen.add_argument("--white-thresh", type=int, default=232)
    p_gen.add_argument("--sat-thresh", type=int, default=26)
    p_gen.add_argument("--style-ref", default=None, help="Optional existing 8-dir part PNG to lock visual style across anims")
    p_gen.add_argument("--no-sync", action="store_true", help="Skip manifest sync (use when running in parallel batch)")

    p_comp = sub.add_parser("compose")
    p_comp.add_argument("--skeleton", default="hd2d_chibi_8dir")
    p_comp.add_argument("--anim", default="walk")
    p_comp.add_argument("--layers", required=True, help="Comma-separated slot:id list in zPos order")
    p_comp.add_argument("--out-name", default="hero_combo")

    sub.add_parser("sync-manifest")

    args = ap.parse_args()
    if args.cmd == "generate":
        if not args.work_dir:
            args.work_dir = str(LPC_DATA_DIR / "_ai_work" / f"skel_{args.skeleton}" / f"part_{args.slot}_{args.id}")
        cmd_generate(args)
    elif args.cmd == "compose":
        cmd_compose(args)
    elif args.cmd == "sync-manifest":
        mp = sync_skeletons_manifest()
        print(json.dumps({"manifest": str(mp)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
