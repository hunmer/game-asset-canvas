#!/usr/bin/env python3
"""
LPC AI Outfit Generator (Route A: standalone wearable clothing layer via libtv General Image 3).

Workflow:
  1. pack:        Packs an existing LPC clothing template (idle 2x4 + walk 9x4 = 44 frames)
                  into a direction-aligned 6x8 (3:4) 4x-upscaled white-background grid.
  2. generate:    Uploads template to LibTV and runs `General Image 3` (nebula-3) image2image.
  3. postprocess: Removes white background (border BFS), optimizes per-cell sub-pixel grid
                  phase + core medoid downsampling back to crisp 1x 64x64 RGBA, slices into
                  standard LPC `idle.png` (128x256) & `walk.png` (576x256), registers into
                  `data/lpc-spritesheets/custom-items.json`, and builds light/dark QA previews
                  composited onto an LPC male mannequin.

Usage:
  python3 gen-outfit.py all \
    --id crimson_noble_coat \
    --name "Crimson Noble Coat (AI)" \
    --desc "中世纪暗红色镶金边贵族长袖外套，高立领，前襟金色排扣与深棕色腰带，袖口有金色滚边，精致16-bit奇幻像素风" \
    --project 25d864d933024411926b7583b0cbc29c
"""

import argparse
import json
import os
import subprocess
import sys
import urllib.request
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image

REPO_ROOT = Path(__file__).resolve().parents[4]
LPC_DATA_DIR = REPO_ROOT / "data" / "lpc-spritesheets"
DEFAULT_TEMPLATE_DIR = LPC_DATA_DIR / "torso" / "clothes" / "longsleeve" / "longsleeve" / "male"
DEFAULT_BODY_DIR = LPC_DATA_DIR / "body" / "bodies" / "male"
DEFAULT_HEAD_DIR = LPC_DATA_DIR / "head" / "heads" / "human" / "male"
CUSTOM_MANIFEST_PATH = LPC_DATA_DIR / "custom-items.json"

CELL = 64
GRID_COLS = 6
GRID_ROWS = 8
SCALE = 4  # 6x8 * 64 = 384x512 -> 4x = 1536x2048 (exact 3:4)

DIR_NAMES = ["up (back)", "left", "down (front)", "right"]


def build_slot_layout():
    """
    Each direction has 11 frames: idle (2) + walk (9).
    Placed in 2 rows of 6 columns (11 frames + 1 blank slot at col 5 of the 2nd row).
    Total: 4 directions * 2 rows = 8 rows x 6 cols (48 cells, 44 active).
    """
    slots = []
    for d in range(4):
        base_row = d * 2
        # idle col 0, 1
        for c in range(2):
            slots.append({
                "grid_r": base_row,
                "grid_c": c,
                "anim": "idle",
                "dir": d,
                "frame": c,
            })
        # walk col 0..3 -> grid col 2..5
        for c in range(4):
            slots.append({
                "grid_r": base_row,
                "grid_c": 2 + c,
                "anim": "walk",
                "dir": d,
                "frame": c,
            })
        # walk col 4..8 -> next row grid col 0..4 (col 5 stays blank)
        for c in range(5):
            slots.append({
                "grid_r": base_row + 1,
                "grid_c": c,
                "anim": "walk",
                "dir": d,
                "frame": 4 + c,
            })
    return slots


def cmd_pack(args):
    work_dir = Path(args.work_dir)
    work_dir.mkdir(parents=True, exist_ok=True)
    tmpl_dir = Path(args.template_dir)

    anims = {}
    for name in ("idle", "walk"):
        p = tmpl_dir / f"{name}.png"
        if not p.exists():
            raise FileNotFoundError(f"Template animation missing: {p}")
        anims[name] = Image.open(p).convert("RGBA")

    slots = build_slot_layout()
    native_w = GRID_COLS * CELL
    native_h = GRID_ROWS * CELL
    canvas_1x = Image.new("RGBA", (native_w, native_h), (255, 255, 255, 255))
    gt_mask = np.zeros((GRID_ROWS, GRID_COLS, CELL, CELL), dtype=np.uint8)

    for s in slots:
        src = anims[s["anim"]]
        sx = s["frame"] * CELL
        sy = s["dir"] * CELL
        crop = src.crop((sx, sy, sx + CELL, sy + CELL))
        arr = np.array(crop)
        gt_mask[s["grid_r"], s["grid_c"]] = (arr[:, :, 3] > 127).astype(np.uint8)

        # Composite onto pure white cell
        cell_bg = Image.new("RGBA", (CELL, CELL), (255, 255, 255, 255))
        cell_bg.alpha_composite(crop)
        canvas_1x.paste(cell_bg, (s["grid_c"] * CELL, s["grid_r"] * CELL))

    tmpl_1x_path = work_dir / "template_6x8_1x.png"
    tmpl_4x_path = work_dir / "template_6x8_4x.png"
    canvas_1x.convert("RGB").save(tmpl_1x_path)
    canvas_4x = canvas_1x.convert("RGB").resize(
        (native_w * SCALE, native_h * SCALE), Image.Resampling.NEAREST
    )
    canvas_4x.save(tmpl_4x_path)

    manifest = {
        "id": args.id,
        "name": args.name,
        "category": args.category,
        "subcategory": args.subcategory,
        "body_type": args.body_type,
        "zPos": args.zpos,
        "cell": CELL,
        "grid_cols": GRID_COLS,
        "grid_rows": GRID_ROWS,
        "scale": SCALE,
        "template_dir": str(tmpl_dir),
        "anim_dims": {
            "idle": [anims["idle"].width // CELL, anims["idle"].height // CELL],
            "walk": [anims["walk"].width // CELL, anims["walk"].height // CELL],
        },
        "slots": slots,
    }
    (work_dir / "manifest.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False))
    np.savez_compressed(work_dir / "gt_mask.npz", gt_mask=gt_mask)

    print(json.dumps({
        "step": "pack",
        "template_4x": str(tmpl_4x_path),
        "size_4x": [canvas_4x.width, canvas_4x.height],
        "active_slots": len(slots),
    }, ensure_ascii=False))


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
    """Extract the generated output image URL from libtv node JSON (data.url[0])."""
    if isinstance(obj, dict):
        data = obj.get("data")
        if isinstance(data, dict):
            u = data.get("url")
            if isinstance(u, list) and u and isinstance(u[0], str) and u[0].startswith("http"):
                return u[0]
            if isinstance(u, str) and u.startswith("http"):
                return u
        for k in ("imageUrl", "outputUrl", "resultUrl"):
            v = obj.get(k)
            if isinstance(v, str) and v.startswith("http"):
                return v
    return None


def cmd_generate(args):
    work_dir = Path(args.work_dir)
    tmpl_4x_path = work_dir / "template_6x8_4x.png"
    if not tmpl_4x_path.exists():
        raise FileNotFoundError(f"Missing template: {tmpl_4x_path}. Run 'pack' first.")

    tag = args.run_tag or args.id
    ref_node_name = f"tmpl_{tag}"
    gen_node_name = f"gen_{tag}"

    # 1. Upload template image
    up_out = run_cmd([
        "libtv", "upload", ref_node_name,
        "-p", args.project,
        "-f", str(tmpl_4x_path),
    ])
    up_json = json.loads(up_out)
    ref_key = up_json.get("nodeKey") or up_json.get("id") or ref_node_name
    sys.stderr.write(f"[generate] Uploaded template node: {ref_node_name} ({ref_key})\n")

    # 2. Build prompt tailored for isolated wearable LPC clothing sprite layer
    prompt = (
        f"严格参考 {{{{Node {ref_key}}}}} 的 6列×8行 像素服装精灵表排布（共48格，3:4画幅），"
        f"将图中的朴素长袖上衣重绘为一件全新的像素风可穿戴服装：{args.desc}。"
        f"核心硬性约束："
        f"1. 每一格中服装的中心位置、比例大小、躯干宽度、袖子摆动姿态必须与参考图逐格精确对齐；"
        f"2. 朝向严格对应：第1-2行全为背面朝上、第3-4行全为朝左、第5-6行全为正面朝下、第7-8行全为朝右；"
        f"3. 第2、4、6、8行的第6列（最右侧一格）必须保持完全纯白空白，不要画任何东西；"
        f"4. 只绘制孤立的服装部件本身，绝对不要画头部、头发、脸部、脖子、手掌、腿脚、鞋子或任何人体皮肤，领口、袖口、下摆内保持留空；"
        f"5. 经典 16-bit RPG 像素艺术风格（LPC 64x64 像素颗粒感），清晰 1px 深色轮廓线，无抗锯齿模糊，无文字，无网格线，无地面投影，背景必须是绝对纯白 #FFFFFF。"
    )

    # 3. Create & run General Image 3 node
    gen_cmd = [
        "libtv", "node", "create", gen_node_name,
        "-p", args.project,
        "-t", "image",
        "--left", ref_key,
        "-s", "model=General Image 3",
        "-s", "modeType=image2image",
        "-s", f"resolution={args.resolution}",
        "-s", "ratio=3:4",
        "-s", f"thinking={args.thinking}",
        "-s", "outputType=png",
        "--prompt", prompt,
        "--run",
    ]
    sys.stderr.write(f"[generate] Running General Image 3 ({args.resolution}, thinking={args.thinking})...\n")
    gen_out = run_cmd(gen_cmd)
    (work_dir / "libtv_run_result.json").write_text(gen_out)

    # Parse last JSON object if multiple lines
    lines = [ln.strip() for ln in gen_out.splitlines() if ln.strip()]
    parsed = json.loads(lines[-1]) if lines else {}
    img_url = extract_image_url(parsed)
    if not img_url:
        # Fallback: query node details
        node_out = run_cmd(["libtv", "node", gen_node_name, "-p", args.project])
        (work_dir / "libtv_node_query.json").write_text(node_out)
        img_url = extract_image_url(json.loads(node_out))

    if not img_url:
        raise RuntimeError(f"Could not find generated image URL in libtv output. See {work_dir / 'libtv_run_result.json'}")

    raw_path = work_dir / "raw_gen.png"
    urllib.request.urlretrieve(img_url, raw_path)
    raw_img = Image.open(raw_path)
    print(json.dumps({
        "step": "generate",
        "node": gen_node_name,
        "url": img_url,
        "raw_path": str(raw_path),
        "raw_size": [raw_img.width, raw_img.height],
    }, ensure_ascii=False))


def border_flood_remove_white(rgb, white_thresh=238, sat_thresh=22):
    """
    BFS flood-fill from all 4 edges of a cell to mark exterior white / near-white haze as background.
    Preserves interior white details (e.g. white collar, white lace).
    """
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
    """
    Sub-pixel grid phase optimization + core-region medoid sampling to recover crisp 1x 64x64 RGBA.
    """
    h, w, _ = cell_rgb.shape
    step_x = w / target_size
    step_y = h / target_size

    # 1. Estimate optimal sub-pixel phase (dx, dy in [-0.4, 0.4] native px) by minimizing intra-block color variance
    best_dx, best_dy = 0.0, 0.0
    best_score = float("inf")
    fg_f = (~bg_mask)
    rgb_f = cell_rgb.astype(np.float32)

    for dy in (-0.3, -0.15, 0.0, 0.15, 0.3):
        for dx in (-0.3, -0.15, 0.0, 0.15, 0.3):
            # Sample two interior points per cell block and measure L1 difference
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

    # 2. Core-region medoid sampling for each 1x pixel
    out = np.zeros((target_size, target_size, 4), dtype=np.uint8)
    for gy in range(target_size):
        y0 = int(round((gy + 0.22 + best_dy) * step_y))
        y1 = int(round((gy + 0.78 + best_dy) * step_y))
        y0 = max(0, min(h - 1, y0))
        y1 = max(y0 + 1, min(h, y1))
        for gx in range(target_size):
            x0 = int(round((gx + 0.22 + best_dx) * step_x))
            x1 = int(round((gx + 0.78 + best_dx) * step_x))
            x0 = max(0, min(w - 1, x0))
            x1 = max(x0 + 1, min(w, x1))

            patch_fg = fg_f[y0:y1, x0:x1]
            fg_ratio = patch_fg.mean()
            if fg_ratio < 0.5:
                continue

            patch_rgb = cell_rgb[y0:y1, x0:x1][patch_fg]
            # Medoid (pixel closest to median RGB) avoids blended anti-aliased colors
            med = np.median(patch_rgb, axis=0)
            dists = np.abs(patch_rgb.astype(np.float32) - med).sum(axis=1)
            chosen = patch_rgb[int(np.argmin(dists))]
            out[gy, gx, :3] = chosen
            out[gy, gx, 3] = 255

    # 3. Clean tiny detached noise blobs (< 3 px)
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

    # 4. Defringe bright neutral exterior halo pixels (anti-aliasing remnants on outer 1px rim)
    alpha = out[:, :, 3] > 0
    for y in range(target_size):
        for x in range(target_size):
            if not alpha[y, x]:
                continue
            # Check if on outer boundary
            is_edge = False
            for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if ny < 0 or ny >= target_size or nx < 0 or nx >= target_size or not alpha[ny, nx]:
                    is_edge = True
                    break
            if is_edge:
                r, g, b = int(out[y, x, 0]), int(out[y, x, 1]), int(out[y, x, 2])
                if min(r, g, b) >= 210 and (max(r, g, b) - min(r, g, b)) <= 24:
                    out[y, x] = (0, 0, 0, 0)

    return out


def register_custom_item(manifest, rel_dir):
    if CUSTOM_MANIFEST_PATH.exists():
        data = json.loads(CUSTOM_MANIFEST_PATH.read_text(encoding="utf-8"))
    else:
        data = {"items": {}, "layers": {}}

    item_key = f"ai_{manifest['category']}_{manifest['id']}"
    data["items"][item_key] = {
        "name": manifest["name"],
        "type_name": manifest["category"],
        "required": [manifest["body_type"]],
        "animations": ["idle", "walk"],
        "path": [manifest["category"], manifest["subcategory"], item_key],
        "replace_in_path": {},
        "preview_row": 2,
        "preview_column": 0,
        "preview_x_offset": 0,
        "preview_y_offset": 0,
        "matchBodyColor": False,
        "recolors": [],
        "aiGenerated": True,
    }
    data["layers"][item_key] = {
        "layer_1": {
            "zPos": manifest["zPos"],
            manifest["body_type"]: rel_dir.rstrip("/") + "/",
        }
    }
    CUSTOM_MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)
    CUSTOM_MANIFEST_PATH.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")
    assets_js = Path(__file__).resolve().parents[1] / "assets" / "custom-items.js"
    assets_js.write_text(
        "// Auto-generated by tools/gen-outfit.py\n"
        f"export const CUSTOM_ITEMS = {json.dumps(data, indent=2, ensure_ascii=False)};\n",
        encoding="utf-8",
    )
    return item_key


def build_qa_previews(out_dir, work_dir, body_dir, head_dir):
    """Composite generated walk.png onto LPC male body+head for visual QA (light & dark bg)."""
    walk_cloth = Image.open(out_dir / "walk.png").convert("RGBA")
    body_p = body_dir / "walk.png"
    head_p = head_dir / "walk.png"

    comp = Image.new("RGBA", walk_cloth.size, (0, 0, 0, 0))
    if body_p.exists():
        comp.alpha_composite(Image.open(body_p).convert("RGBA"))
    # Follow real LPC zPos order: body(10) -> torso(35) -> head(100)
    comp.alpha_composite(walk_cloth)
    if head_p.exists():
        comp.alpha_composite(Image.open(head_p).convert("RGBA"))

    # Create 2-panel comparison: top = worn on mannequin, bottom = isolated clothing
    w, h = walk_cloth.size
    for theme, bg_col in (("light", (238, 240, 244, 255)), ("dark", (24, 28, 43, 255))):
        panel = Image.new("RGBA", (w, h * 2 + 8), bg_col)
        panel.alpha_composite(comp, (0, 0))
        panel.alpha_composite(walk_cloth, (0, h + 8))
        preview = panel.convert("RGB").resize((w * 2, (h * 2 + 8) * 2), Image.Resampling.NEAREST)
        preview.save(work_dir / f"qa_walk_{theme}.png")


def cmd_postprocess(args):
    work_dir = Path(args.work_dir)
    manifest = json.loads((work_dir / "manifest.json").read_text(encoding="utf-8"))
    gt_mask = np.load(work_dir / "gt_mask.npz")["gt_mask"]
    raw_path = Path(args.raw) if args.raw else (work_dir / "raw_gen.png")
    if not raw_path.exists():
        raise FileNotFoundError(f"Missing raw image: {raw_path}")

    raw_rgb = np.array(Image.open(raw_path).convert("RGB"))
    rh, rw, _ = raw_rgb.shape
    cols = manifest["grid_cols"]
    rows = manifest["grid_rows"]
    cell_w = rw / cols
    cell_h = rh / rows

    # Prepare output animation canvases
    anim_canvases = {}
    for anim_name, (acols, arows) in manifest["anim_dims"].items():
        anim_canvases[anim_name] = Image.new("RGBA", (acols * CELL, arows * CELL), (0, 0, 0, 0))

    drifts = []
    empty_cells = 0
    for s in manifest["slots"]:
        r, c = s["grid_r"], s["grid_c"]
        y0 = int(round(r * cell_h))
        y1 = int(round((r + 1) * cell_h))
        x0 = int(round(c * cell_w))
        x1 = int(round((c + 1) * cell_w))
        cell_rgb = raw_rgb[y0:y1, x0:x1]

        bg = border_flood_remove_white(cell_rgb, white_thresh=args.white_thresh, sat_thresh=args.sat_thresh)
        px64 = downsample_cell_perfect_pixel(cell_rgb, bg, target_size=CELL)

        # Measure centroid drift vs template mask
        gen_m = px64[:, :, 3] > 0
        ref_m = gt_mask[r, c] > 0
        if gen_m.sum() == 0:
            empty_cells += 1
        elif ref_m.sum() > 0:
            gy, gx = np.nonzero(gen_m)
            ry, rx = np.nonzero(ref_m)
            drift = float(np.hypot(gy.mean() - ry.mean(), gx.mean() - rx.mean()))
            drifts.append(drift)

        cell_img = Image.fromarray(px64, mode="RGBA")
        anim_canvases[s["anim"]].paste(cell_img, (s["frame"] * CELL, s["dir"] * CELL))

    rel_dir = f"{manifest['category']}/{manifest['subcategory']}/{manifest['id']}/{manifest['body_type']}"
    out_dir = LPC_DATA_DIR / rel_dir
    out_dir.mkdir(parents=True, exist_ok=True)
    for anim_name, img in anim_canvases.items():
        if getattr(args, "mirror_lr", False):
            # Replace right-facing row (row 3) with horizontally flipped left-facing row (row 1)
            cols_n = img.width // CELL
            for f in range(cols_n):
                left_cell = img.crop((f * CELL, 1 * CELL, (f + 1) * CELL, 2 * CELL))
                img.paste(left_cell.transpose(Image.Transpose.FLIP_LEFT_RIGHT), (f * CELL, 3 * CELL))
        img.save(out_dir / f"{anim_name}.png")

    item_key = register_custom_item(manifest, rel_dir)
    build_qa_previews(out_dir, work_dir, DEFAULT_BODY_DIR, DEFAULT_HEAD_DIR)

    metrics = {
        "step": "postprocess",
        "item_key": item_key,
        "out_dir": str(out_dir),
        "manifest_updated": str(CUSTOM_MANIFEST_PATH),
        "qa_light": str(work_dir / "qa_walk_light.png"),
        "qa_dark": str(work_dir / "qa_walk_dark.png"),
        "empty_cells": empty_cells,
        "mean_centroid_drift_px": round(float(np.mean(drifts)), 2) if drifts else None,
        "max_centroid_drift_px": round(float(np.max(drifts)), 2) if drifts else None,
    }
    print(json.dumps(metrics, ensure_ascii=False, indent=2))


def main():
    ap = argparse.ArgumentParser(description="Generate LPC wearable outfit via LibTV General Image 3")
    sub = ap.add_subparsers(dest="cmd", required=True)

    def add_common(p):
        p.add_argument("--id", required=True, help="Unique outfit id (e.g. crimson_noble_coat)")
        p.add_argument("--name", default=None, help="Display name in workshop")
        p.add_argument("--work-dir", default=None, help="Intermediate workspace directory")
        p.add_argument("--category", default="torso", help="LPC top category (default: torso)")
        p.add_argument("--subcategory", default="ai_custom", help="LPC subcategory (default: ai_custom)")
        p.add_argument("--body-type", default="male", help="LPC body type (default: male)")
        p.add_argument("--zpos", type=int, default=35, help="LPC zPos (default: 35 for torso)")
        p.add_argument("--template-dir", default=str(DEFAULT_TEMPLATE_DIR), help="Source LPC clothing anim dir")

    p_pack = sub.add_parser("pack")
    add_common(p_pack)

    p_gen = sub.add_parser("generate")
    add_common(p_gen)
    p_gen.add_argument("--desc", required=True, help="Detailed outfit visual description")
    p_gen.add_argument("--project", required=True, help="LibTV project UUID")
    p_gen.add_argument("--resolution", default="2K", choices=["1K", "2K", "4K"])
    p_gen.add_argument("--thinking", default="MEDIUM", choices=["MINIMAL", "MEDIUM", "HIGH"])
    p_gen.add_argument("--run-tag", default=None, help="Unique node name suffix")

    p_post = sub.add_parser("postprocess")
    add_common(p_post)
    p_post.add_argument("--raw", default=None, help="Path to raw generated PNG")
    p_post.add_argument("--white-thresh", type=int, default=236)
    p_post.add_argument("--sat-thresh", type=int, default=24)
    p_post.add_argument("--mirror-lr", action="store_true", help="Mirror left row (row 1) to right row (row 3) for symmetric outfits")

    p_all = sub.add_parser("all")
    add_common(p_all)
    p_all.add_argument("--desc", required=True, help="Detailed outfit visual description")
    p_all.add_argument("--project", required=True, help="LibTV project UUID")
    p_all.add_argument("--resolution", default="2K", choices=["1K", "2K", "4K"])
    p_all.add_argument("--thinking", default="MEDIUM", choices=["MINIMAL", "MEDIUM", "HIGH"])
    p_all.add_argument("--run-tag", default=None, help="Unique node name suffix")
    p_all.add_argument("--raw", default=None)
    p_all.add_argument("--white-thresh", type=int, default=236)
    p_all.add_argument("--sat-thresh", type=int, default=24)
    p_all.add_argument("--mirror-lr", action="store_true", help="Mirror left row (row 1) to right row (row 3) for symmetric outfits")

    args = ap.parse_args()
    if not args.name:
        args.name = args.id.replace("_", " ").title() + " (AI)"
    if not args.work_dir:
        args.work_dir = str(LPC_DATA_DIR / "_ai_work" / args.id)

    if args.cmd == "pack":
        cmd_pack(args)
    elif args.cmd == "generate":
        cmd_generate(args)
    elif args.cmd == "postprocess":
        cmd_postprocess(args)
    elif args.cmd == "all":
        cmd_pack(args)
        cmd_generate(args)
        cmd_postprocess(args)


if __name__ == "__main__":
    main()
