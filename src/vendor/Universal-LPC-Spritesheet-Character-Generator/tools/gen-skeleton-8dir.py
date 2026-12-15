#!/usr/bin/env python3
"""
8-Direction Custom Skeleton Generator (via LibTV General Image 3).

Takes a 6x9 (384x576, 64x64/cell) 3-direction (Down / Left / Up) x 3-anim (run / walk / idle)
reference sprite sheet and produces a full 8-direction bald base-body skeleton:
  Step 1 (base3):   Strips clothing/hair/accessories from the 6x9 source to create a clean
                    3-direction (S, W, N) bald base-body mannequin (ratio 2:3).
  Step 2 (diag2):   Using the 3-direction base body as reference, generates the two 45-degree
                    diagonal directions (SW = Down-Left, NW = Up-Left) across run/walk/idle
                    in a 6x6 (1:1) grid.
  Step 3 (assemble): Post-processes both sheets to crisp 1x 64x64 RGBA, snaps diagonal foot-Y
                    and center-X to match the 3-dir base, mirrors (SW/W/NW -> SE/E/NE), and
                    outputs standard 8-direction sheets (384x512, 6 cols x 8 rows) + QA previews.

8-Direction Row Order (clockwise starting South):
  Row 0: S  (Down)
  Row 1: SW (Down-Left)
  Row 2: W  (Left)
  Row 3: NW (Up-Left)
  Row 4: N  (Up)
  Row 5: NE (Up-Right, mirrored from NW)
  Row 6: E  (Right, mirrored from W)
  Row 7: SE (Down-Right, mirrored from SW)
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


def run_cmd(cmd):
    p = subprocess.run(cmd, capture_output=True, text=True)
    if p.returncode != 0:
        sys.stderr.write(f"[ERROR] Command failed ({p.returncode}): {' '.join(cmd)}\n")
        if p.stdout:
            sys.stderr.write(f"STDOUT:\n{p.stdout}\n")
        if p.stderr:
            sys.stderr.write(f"STDERR:\n{p.stderr}\n")
        raise RuntimeError(f"Command failed: {' '.join(cmd)}")
    return p.stdout.strip()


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


def border_flood_remove_white(rgb, white_thresh=236, sat_thresh=24):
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


def downsample_cell_perfect_pixel(cell_rgb, bg_mask, target_size=64):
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
            if m.sum() < 10:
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
                if min(r, g, b) >= 210 and (max(r, g, b) - min(r, g, b)) <= 24:
                    out[y, x] = (0, 0, 0, 0)

    return out


def recover_grid_1x(raw_path, cols, rows, white_thresh=236, sat_thresh=24):
    raw_rgb = np.array(Image.open(raw_path).convert("RGB"))
    rh, rw, _ = raw_rgb.shape
    cw, ch = rw / cols, rh / rows
    out = Image.new("RGBA", (cols * CELL, rows * CELL), (0, 0, 0, 0))
    for r in range(rows):
        for c in range(cols):
            y0, y1 = int(round(r * ch)), int(round((r + 1) * ch))
            x0, x1 = int(round(c * cw)), int(round((c + 1) * cw))
            cell_rgb = raw_rgb[y0:y1, x0:x1]
            bg = border_flood_remove_white(cell_rgb, white_thresh=white_thresh, sat_thresh=sat_thresh)
            px64 = downsample_cell_perfect_pixel(cell_rgb, bg, target_size=CELL)
            out.paste(Image.fromarray(px64, mode="RGBA"), (c * CELL, r * CELL))
    return out


def cell_bbox(cell_arr):
    ys, xs = np.nonzero(cell_arr[:, :, 3] > 0)
    if len(ys) == 0:
        return None
    return int(ys.min()), int(ys.max()), int(xs.min()), int(xs.max()), float(xs.mean())


def normalize_cell_height(cell_img, target_h, target_fy, target_cx):
    """Uniformly rescale sprite inside 64x64 cell to match target height, then anchor foot-Y and center-X."""
    arr = np.array(cell_img)
    bb = cell_bbox(arr)
    if bb is None:
        return cell_img
    y0, y1, x0, x1, _ = bb
    cur_h = y1 - y0 + 1
    cur_w = x1 - x0 + 1
    crop = cell_img.crop((x0, y0, x1 + 1, y1 + 1))

    if target_h > 0 and abs(cur_h - target_h) >= 2:
        ratio = target_h / float(cur_h)
        new_h = max(1, int(round(cur_h * ratio)))
        new_w = max(1, int(round(cur_w * ratio)))
        crop = crop.resize((new_w, new_h), Image.Resampling.NEAREST)
    else:
        new_w, new_h = cur_w, cur_h

    out = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
    paste_x = int(round(target_cx - new_w / 2.0))
    paste_y = int(round(target_fy - new_h + 1))
    paste_x = max(0, min(CELL - new_w, paste_x))
    paste_y = max(0, min(CELL - new_h, paste_y))
    out.paste(crop, (paste_x, paste_y))
    return out


def shift_cell(cell_arr, dx, dy):
    if dx == 0 and dy == 0:
        return cell_arr
    h, w, _ = cell_arr.shape
    out = np.zeros_like(cell_arr)
    src_y0 = max(0, -dy)
    src_y1 = min(h, h - dy)
    src_x0 = max(0, -dx)
    src_x1 = min(w, w - dx)
    dst_y0 = max(0, dy)
    dst_y1 = dst_y0 + (src_y1 - src_y0)
    dst_x0 = max(0, dx)
    dst_x1 = dst_x0 + (src_x1 - src_x0)
    if src_y1 > src_y0 and src_x1 > src_x0:
        out[dst_y0:dst_y1, dst_x0:dst_x1] = cell_arr[src_y0:src_y1, src_x0:src_x1]
    return out


def libtv_generate(project, ref_files, node_prefix, prompt, ratio, resolution="2K", thinking="HIGH", work_dir=Path(".")):
    ref_keys = []
    for name, fpath in ref_files:
        up_out = run_cmd(["libtv", "upload", name, "-p", project, "-f", str(fpath)])
        up_json = json.loads(up_out)
        key = up_json.get("nodeKey") or up_json.get("id") or name
        ref_keys.append((name, key))
        sys.stderr.write(f"[libtv] Uploaded {name} -> {key}\n")

    rendered_prompt = prompt
    for idx, (name, key) in enumerate(ref_keys, start=1):
        rendered_prompt = rendered_prompt.replace(f"{{REF{idx}}}", f"{{{{Node {key}}}}}")

    cmd = ["libtv", "node", "create", node_prefix, "-p", project, "-t", "image"]
    for _, key in ref_keys:
        cmd += ["--left", key]
    cmd += [
        "-s", "model=General Image 3",
        "-s", "modeType=image2image",
        "-s", f"resolution={resolution}",
        "-s", f"ratio={ratio}",
        "-s", f"thinking={thinking}",
        "-s", "outputType=png",
        "--prompt", rendered_prompt,
        "--run",
    ]
    sys.stderr.write(f"[libtv] Running General Image 3 ({node_prefix}, {resolution}, {ratio}, thinking={thinking})...\n")
    gen_out = run_cmd(cmd)
    (work_dir / f"{node_prefix}_result.json").write_text(gen_out)

    lines = [ln.strip() for ln in gen_out.splitlines() if ln.strip()]
    parsed = json.loads(lines[-1]) if lines else {}
    img_url = extract_image_url(parsed)
    if not img_url:
        node_out = run_cmd(["libtv", "node", node_prefix, "-p", project])
        img_url = extract_image_url(json.loads(node_out))
    if not img_url:
        raise RuntimeError(f"No output URL found for {node_prefix}")

    raw_path = work_dir / f"{node_prefix}_raw.png"
    urllib.request.urlretrieve(img_url, raw_path)
    return raw_path, img_url


def cmd_base3(args):
    work_dir = Path(args.work_dir)
    work_dir.mkdir(parents=True, exist_ok=True)
    src = Image.open(args.src).convert("RGBA")
    if src.size != (384, 576):
        raise ValueError(f"Expected 384x576 (6x9) source sheet, got {src.size}")

    bg = Image.new("RGBA", src.size, (255, 255, 255, 255))
    bg.alpha_composite(src)
    src_4x_path = work_dir / "src_6x9_4x.png"
    bg.convert("RGB").resize((src.width * SCALE, src.height * SCALE), Image.Resampling.NEAREST).save(src_4x_path)

    tag = args.run_tag or args.id
    prompt = (
        "严格参考 {REF1} 的 6列×9行 像素精灵表（2:3画幅），将图中的人物脱去头巾、头发、围裙、裙子和外衣，"
        "重绘为一个【光头、无头发、穿极简浅灰色贴身无袖背心与短裤】的通用游戏换装标准素体人偶（Base Body Mannequin）。"
        "核心硬性约束："
        "1. 每一格中素体的中心位置、头身比、脚底落点、双臂摆动与迈腿姿态必须与 {REF1} 逐格 100% 像素级对齐；"
        "2. 朝向与动作完全保持一致：第1-3行奔跑（下/左/上）、第4-6行行走（下/左/上）、第7-9行待机（下/左/上）；"
        "3. 头部为光滑圆润的光头（保留原本柔和的浅肤色和简洁像素豆豆眼，背面无脸），不带任何帽子、头巾、发型或配饰；"
        "4. 躯干仅穿极简紧身浅灰无袖背心和短裤，完全露出光滑的手臂、手掌、小腿与双脚，方便后续在其上叠穿任意衣服；"
        "5. 严格保持 {REF1} 的 HD-2D 16-bit 像素艺术风格与深棕色 1px 外轮廓线，无抗锯齿模糊，无文字，无网格线，无地面投影，背景必须是绝对纯白 #FFFFFF。"
    )
    raw_path, url = libtv_generate(
        project=args.project,
        ref_files=[(f"src_{tag}", src_4x_path)],
        node_prefix=f"base3_{tag}",
        prompt=prompt,
        ratio="2:3",
        resolution=args.resolution,
        thinking=args.thinking,
        work_dir=work_dir,
    )
    base3_1x = recover_grid_1x(raw_path, cols=6, rows=9)
    base3_1x_path = work_dir / "base3_6x9_1x.png"
    base3_1x.save(base3_1x_path)

    # Save 4x white-bg version for Step 2 reference
    b_bg = Image.new("RGBA", base3_1x.size, (255, 255, 255, 255))
    b_bg.alpha_composite(base3_1x)
    b_bg.convert("RGB").resize((base3_1x.width * SCALE, base3_1x.height * SCALE), Image.Resampling.NEAREST).save(
        work_dir / "base3_6x9_4x.png"
    )
    print(json.dumps({"step": "base3", "url": url, "base3_1x": str(base3_1x_path)}, ensure_ascii=False))


def cmd_diag2(args):
    work_dir = Path(args.work_dir)
    base3_4x_path = work_dir / "base3_6x9_4x.png"
    if not base3_4x_path.exists():
        raise FileNotFoundError(f"Missing {base3_4x_path}. Run base3 first.")

    tag = args.run_tag or args.id
    prompt = (
        "严格参考 {REF1} 中的 HD-2D 像素光头标准素体人偶（浅肤色光头、简洁像素眼、极简浅灰贴身无袖背心与短裤、深棕色 1px 轮廓线、相同的Q版头身比与脚底高度），"
        "生成一张 6列×6行（共36格，1:1正方形等距网格）的【斜向 45° 动作补充精灵表】，每一格都是同一个光头素体人偶。"
        "6行内容严格按以下顺序排布（每行均为6帧循环动作，与参考图的奔跑/行走/待机步态节奏一致）："
        "第1行：奔跑（Run）— 朝向左下方 45°（斜前左，露出3/4正面脸与眼睛，向左下奔跑迈腿摆臂，6帧）；"
        "第2行：奔跑（Run）— 朝向左上方 45°（斜后左，露出3/4后脑勺与背部，无正面五官，向左上奔跑迈腿摆臂，6帧）；"
        "第3行：行走（Walk）— 朝向左下方 45°（斜前左，露出3/4正面脸与眼睛，自然行走，6帧）；"
        "第4行：行走（Walk）— 朝向左上方 45°（斜后左，露出3/4后脑勺与背部，无正面五官，自然行走，6帧）；"
        "第5行：待机（Idle）— 朝向左下方 45°（斜前左，站立轻微呼吸起伏，6帧）；"
        "第6行：待机（Idle）— 朝向左上方 45°（斜后左，站立轻微呼吸起伏，6帧）。"
        "核心硬性约束："
        "1. 所有36格的大小、头身比、像素颗粒度、肤色、浅灰底衣与 {REF1} 完全一致；"
        "2. 严格等距排布在 6列×6行 网格中心，每格人物脚底水平对齐、互不越界；"
        "3. 保持光头无头发无配饰；纯白背景 #FFFFFF，无网格线、无文字、无地面投影。"
    )
    raw_path, url = libtv_generate(
        project=args.project,
        ref_files=[(f"b3_{tag}", base3_4x_path)],
        node_prefix=f"diag2_{tag}",
        prompt=prompt,
        ratio="1:1",
        resolution=args.resolution,
        thinking=args.thinking,
        work_dir=work_dir,
    )
    diag2_1x = recover_grid_1x(raw_path, cols=6, rows=6)
    diag2_1x_path = work_dir / "diag2_6x6_1x.png"
    diag2_1x.save(diag2_1x_path)
    print(json.dumps({"step": "diag2", "url": url, "diag2_1x": str(diag2_1x_path)}, ensure_ascii=False))


def cmd_assemble(args):
    work_dir = Path(args.work_dir)
    base3 = Image.open(work_dir / "base3_6x9_1x.png").convert("RGBA")
    diag2 = Image.open(work_dir / "diag2_6x6_1x.png").convert("RGBA")

    out_dir = LPC_DATA_DIR / "custom_skeletons" / args.id / "body"
    out_dir.mkdir(parents=True, exist_ok=True)

    flip_rows = set()
    if getattr(args, "flip_diag_rows", ""):
        flip_rows = {int(x.strip()) for x in args.flip_diag_rows.split(",") if x.strip()}

    # Compute reference target height, foot-Y and center-X per animation from base3
    anim_names = ["run", "walk", "idle"]
    summary = {}

    for a_idx, anim in enumerate(anim_names):
        b_s = a_idx * 3 + 0   # Down (S)
        b_w = a_idx * 3 + 1   # Left (W)
        b_n = a_idx * 3 + 2   # Up (N)
        d_sw = a_idx * 2 + 0  # Down-Left (SW)
        d_nw = a_idx * 2 + 1  # Up-Left (NW)

        ref_hs, ref_foots, ref_cxs = [], [], []
        for r_ref in (b_s, b_w, b_n):
            for f in range(6):
                arr = np.array(base3.crop((f * CELL, r_ref * CELL, (f + 1) * CELL, (r_ref + 1) * CELL)))
                bb = cell_bbox(arr)
                if bb is not None:
                    ref_hs.append(bb[1] - bb[0] + 1)
                    ref_foots.append(bb[1])
                    ref_cxs.append(bb[4])
        target_h = int(round(np.median(ref_hs))) if ref_hs else 36
        target_fy = int(round(np.median(ref_foots))) if ref_foots else 54
        target_cx = float(np.median(ref_cxs)) if ref_cxs else 32.0

        # Build 6x8 sheet (384x512): S, SW, W, NW, N, NE, E, SE
        sheet = Image.new("RGBA", (6 * CELL, 8 * CELL), (0, 0, 0, 0))

        def get_row(img, row_idx, normalize=False, flip_h=False):
            cells = []
            for f in range(6):
                c_img = img.crop((f * CELL, row_idx * CELL, (f + 1) * CELL, (row_idx + 1) * CELL))
                if flip_h:
                    c_img = c_img.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
                if normalize:
                    c_img = normalize_cell_height(c_img, target_h, target_fy, target_cx)
                cells.append(c_img)
            return cells

        rows_8 = {
            0: get_row(base3, b_s, normalize=False),
            1: get_row(diag2, d_sw, normalize=True, flip_h=(d_sw in flip_rows)),
            2: get_row(base3, b_w, normalize=False),
            3: get_row(diag2, d_nw, normalize=True, flip_h=(d_nw in flip_rows)),
            4: get_row(base3, b_n, normalize=False),
        }
        # Mirror NE from NW, E from W, SE from SW
        rows_8[5] = [c.transpose(Image.Transpose.FLIP_LEFT_RIGHT) for c in rows_8[3]]
        rows_8[6] = [c.transpose(Image.Transpose.FLIP_LEFT_RIGHT) for c in rows_8[2]]
        rows_8[7] = [c.transpose(Image.Transpose.FLIP_LEFT_RIGHT) for c in rows_8[1]]

        for r_idx in range(8):
            for f in range(6):
                sheet.paste(rows_8[r_idx][f], (f * CELL, r_idx * CELL))

        out_path = out_dir / f"{anim}.png"
        sheet.save(out_path)
        summary[anim] = str(out_path)

        # Save dark & light 2x QA previews
        for theme, bg_col in (("dark", (24, 28, 43, 255)), ("light", (238, 240, 244, 255))):
            p = Image.new("RGBA", sheet.size, bg_col)
            p.alpha_composite(sheet)
            p.convert("RGB").resize((sheet.width * 2, sheet.height * 2), Image.Resampling.NEAREST).save(
                work_dir / f"qa_8dir_{anim}_{theme}.png"
            )

    print(json.dumps({
        "step": "assemble",
        "skeleton_id": args.id,
        "out_dir": str(out_dir),
        "sheets": summary,
        "qa_walk_dark": str(work_dir / "qa_8dir_walk_dark.png"),
        "qa_run_dark": str(work_dir / "qa_8dir_run_dark.png"),
        "qa_idle_dark": str(work_dir / "qa_8dir_idle_dark.png"),
    }, ensure_ascii=False, indent=2))


def main():
    ap = argparse.ArgumentParser(description="Build 8-dir HD-2D base skeleton via LibTV General Image 3")
    sub = ap.add_subparsers(dest="cmd", required=True)

    def add_common(p):
        p.add_argument("--id", default="hd2d_chibi_8dir")
        p.add_argument("--work-dir", default=None)
        p.add_argument("--src", default=None)
        p.add_argument("--project", default="25d864d933024411926b7583b0cbc29c")
        p.add_argument("--resolution", default="2K", choices=["1K", "2K", "4K"])
        p.add_argument("--thinking", default="HIGH", choices=["MINIMAL", "MEDIUM", "HIGH"])
        p.add_argument("--run-tag", default=None)
        p.add_argument("--flip-diag-rows", default="", help="Comma-separated diag2 row indices (0-5) to horizontally flip before mirroring")

    for name in ("base3", "diag2", "assemble", "all"):
        add_common(sub.add_parser(name))

    args = ap.parse_args()
    if not args.work_dir:
        args.work_dir = str(LPC_DATA_DIR / "_ai_work" / f"skel_{args.id}")

    if args.cmd == "base3":
        cmd_base3(args)
    elif args.cmd == "diag2":
        cmd_diag2(args)
    elif args.cmd == "assemble":
        cmd_assemble(args)
    elif args.cmd == "all":
        cmd_base3(args)
        cmd_diag2(args)
        cmd_assemble(args)


if __name__ == "__main__":
    main()
