#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
make_views.py —— 画一张适用于 sprite-stacking 的「四面图」示例（chunky 像素风拉力小车）。

产物 views.png：1x4 单行（TOP, SIDE, FRONT, BACK），纯平白底，视图间距 48px，
每个视图带 1px 深色描边，整体 8x NEAREST 放大（无抗锯齿）。

尺寸约定（含 1px 描边）——四视图比例必须互锁：
    TOP   46 x 26   行=车长(46) 列=车宽(26)；车头朝下（俯视，front points DOWN）
    SIDE  46 x 18   列=车长(46) 行=车高(18)；车头朝左（front points LEFT）
    FRONT 26 x 18   列=车宽(26) 行=车高(18)
    BACK  26 x 18   同 FRONT，从车尾看
内芯（不含描边）为 44x24 / 44x16 / 24x16。长度/宽度/高度在四个视图间逐像素对齐。

切片（--slices = SIDE 视图含描边的高度 18）：
    python3 src/vendor/sprite-stacking/skills/sprite-stacking/scripts/views_to_slices.py \
        src/assets/sprite-stack/rally-car/views.png \
        src/assets/sprite-stack/rally-car/slices.png \
        --slices 18 --preview check.png --html viewer.html

体素 carving 约定（画图时已对齐）：
    side 列 c  <->  top 行 (43-c)（车头一边在左、一边在下，切片器会翻转 side 对齐）
    front 列 j <->  top 列 j（不镜像）；back 列 j <-> top 列 (23-j)（镜像）
    side/front/back 行号（高度）直接对应。
"""

from pathlib import Path

import numpy as np
from PIL import Image

# ---------------------------------------------------------------- 调色板
# 3-4 色 hue-shift 渐变：阴影偏冷（偏紫），高光偏暖（偏橙），无渐变无抗锯齿。
BODY_S3 = (98, 22, 46)      # 车身 深影（冷）
BODY_S2 = (146, 30, 44)     # 车身 影
BODY_S1 = (198, 44, 48)     # 车身 中间调
BODY_S0 = (226, 82, 54)     # 车身 暖亮
BODY_H = (246, 140, 84)     # 车身 高光（更暖）
GLASS_D = (26, 38, 62)      # 玻璃 暗（冷蓝）
GLASS_M = (44, 66, 102)     # 玻璃 中间
GLASS_H = (92, 132, 168)    # 玻璃 高光条
TIRE = (36, 38, 44)         # 胎
RIM_M = (150, 154, 162)     # 轮辋
RIM_H = (206, 210, 216)     # 轮辋高光
TRIM_D = (86, 90, 100)      # 保险杠 深灰
TRIM_M = (128, 132, 142)    # 保险杠 中灰
TRIM_L = (176, 180, 188)    # 保险杠 亮灰
HEAD_L = (255, 232, 160)    # 前灯
HEAD_H = (255, 250, 224)    # 前灯 芯
TAIL = (255, 88, 44)        # 尾灯
STRIPE_C = (246, 236, 200)  # 拉力条纹 奶油
STRIPE_W = (252, 252, 250)  # 拉力条纹 白
GRILLE = (30, 32, 40)       # 格栅/底部暗
PLATE = (230, 232, 224)     # 车牌
OUTLINE = (26, 28, 36)      # 1px 视图描边（亮度 < 70，切片器会剥掉）

# 内芯尺寸：车长 / 车宽 / 车高（art px，不含描边）
L, W, H = 44, 24, 16
SCALE, GAP, MARGIN = 8, 48, 24  # 放大倍数 / 视图间距 / 页边距（最终图上）


def px(a, x, y, c):
    a[y, x, 0], a[y, x, 1], a[y, x, 2] = c
    a[y, x, 3] = 255


def rect(a, x0, y0, x1, y1, c):
    a[y0 : y1 + 1, x0 : x1 + 1, 0:3] = np.array(c, np.uint8)
    a[y0 : y1 + 1, x0 : x1 + 1, 3] = 255


def paint_glass(a, spans, streaks=()):
    """spans: [(y, x0, x1)] 玻璃区域；自动描 1px 深边（与车身相邻处），再点高光。"""
    gmask = np.zeros(a.shape[:2], bool)
    for y, x0, x1 in spans:
        for x in range(x0, x1 + 1):
            px(a, x, y, GLASS_M)
            gmask[y, x] = True
    pad = np.pad(gmask, 1)
    inner = pad[:-2, 1:-1] & pad[2:, 1:-1] & pad[1:-1, :-2] & pad[1:-1, 2:]
    for y, x in zip(*np.nonzero(gmask & ~inner)):
        a[y, x, 0:3] = GLASS_D
    for x, y in streaks:
        if gmask[y, x]:
            px(a, x, y, GLASS_H)


# ---------------------------------------------------------------- TOP 俯视
def draw_top():
    """44 行(0=车尾 → 43=车头) x 24 列。车头朝下。"""
    a = np.zeros((L, W, 4), np.uint8)
    for y in range(L):
        if y in (0, 43):
            x0, x1 = 5, 18
        elif y in (1, 42):
            x0, x1 = 3, 20
        elif y in (2, 41):
            x0, x1 = 2, 21
        elif y in (3, 40):
            x0, x1 = 1, 22
        else:
            x0, x1 = 0, 23
        rect(a, x0, y, x1, y, BODY_S1)

    # 前后保险杠
    rect(a, 5, 0, 18, 0, TRIM_D)
    rect(a, 3, 1, 20, 1, TRIM_L)
    rect(a, 3, 42, 20, 42, TRIM_L)
    rect(a, 5, 43, 18, 43, TRIM_D)
    # 尾灯 / 前灯（保险杠角上）
    rect(a, 4, 1, 6, 1, TAIL)
    rect(a, 17, 1, 19, 1, TAIL)
    rect(a, 3, 42, 5, 42, HEAD_L)
    rect(a, 18, 42, 20, 42, HEAD_L)
    px(a, 4, 42, HEAD_H)
    px(a, 19, 42, HEAD_H)

    # 亮边（面板高光区，都是 2px 以上的带，不做 1px 细线）
    rect(a, 2, 2, 21, 2, BODY_S0)      # 尾箱沿
    rect(a, 0, 6, 23, 6, BODY_S0)      # 车顶后沿
    rect(a, 0, 12, 23, 12, BODY_S0)    # 后风挡下沿
    rect(a, 0, 29, 23, 29, BODY_S0)    # 雨刮基座线
    rect(a, 2, 41, 21, 41, BODY_S0)    # 引擎盖前沿
    rect(a, 0, 30, 1, 40, BODY_S0)     # 引擎盖两侧叶子板棱
    rect(a, 22, 30, 23, 40, BODY_S0)
    rect(a, 5, 13, 18, 13, BODY_S0)    # 车顶后缘
    rect(a, 5, 23, 18, 23, BODY_S0)    # 车顶前缘

    # 玻璃：后风挡 / 侧窗 / 前风挡
    paint_glass(a, [(7, 8, 15), (8, 7, 16), (9, 6, 17), (10, 6, 17), (11, 6, 17)],
                [(10, 8), (11, 9), (12, 10)])
    paint_glass(a, [(y, 2, 4) for y in range(13, 24)] + [(y, 19, 21) for y in range(13, 24)],
                [(3, 17), (20, 19)])
    paint_glass(a, [(24, 7, 16), (25, 6, 17), (26, 6, 17), (27, 6, 17), (28, 6, 17)],
                [(9, 25), (10, 25), (11, 26)])
    for x in list(range(0, 7)) + list(range(17, 24)):  # 前风挡两侧的雨刮基座
        px(a, x, 24, BODY_S0)

    # 拉力双条纹（奶油 3px + 白 3px，贯穿引擎盖/车顶/尾箱，跳过玻璃）
    glass_rows = set(range(7, 12)) | set(range(24, 29))
    for y in range(2, 42):
        if y in glass_rows:
            continue
        for x in range(9, 15):
            if a[y, x, 3] > 0:
                px(a, x, y, STRIPE_C if x < 12 else STRIPE_W)
    return a


# ---------------------------------------------------------------- SIDE 侧视
def draw_side():
    """16 行(0=顶 → 15=地面) x 44 列(0=车头 → 43=车尾)。车头朝左。"""
    a = np.zeros((H, L, 4), np.uint8)
    tops = ([7] + [6] * 3                    # 列 0-3   前鼻
            + [5] * 11                       # 列 4-14  引擎盖
            + [5, 4, 3, 2, 1]                # 列 15-19 前风挡斜面
            + [0] * 11                       # 列 20-30 车顶
            + [1, 1, 2, 2, 3, 3, 4]          # 列 31-37 尾门斜面
            + [4] * 5                        # 列 38-42 尾门
            + [5])                           # 列 43    后保险杠
    wheels = set(range(8, 15)) | set(range(30, 37))
    for x in range(L):
        bot = 15 if x in wheels else 13
        rect(a, x, tops[x], x, bot, BODY_S1)

    # 车顶高光带
    rect(a, 20, 0, 30, 0, BODY_S0)
    # 尾门上沿
    rect(a, 38, 4, 42, 4, BODY_S0)

    # 玻璃：前风挡斜面 + 侧窗(B 柱 25-26) + 尾门斜面，统一深边
    spans = []
    for x in range(16, 20):
        spans += [(y, x, x) for y in range(tops[x], 5)]
    for x in list(range(20, 25)) + list(range(27, 31)):
        spans += [(y, x, x) for y in range(2, 5)]
    for x in range(31, 38):
        spans += [(y, x, x) for y in range(tops[x], 5)]
    paint_glass(a, spans, [(18, 3), (21, 3), (22, 3), (28, 3), (32, 3), (33, 3)])
    for x in (25, 26):  # B 柱
        for y in range(2, 5):
            px(a, x, y, BODY_S1)

    # 腰线（肩部高光，行 5）
    for x in range(4, 43):
        if a[5, x, 3] > 0:
            px(a, x, 5, BODY_S0)
    # 轮拱阴影（行 5-6，轮位 ±1）
    for x in list(range(7, 16)) + list(range(29, 38)):
        for y in (5, 6):
            if a[y, x, 3] > 0:
                px(a, x, y, BODY_S2)
    # 侧裙影（行 13）
    for x in range(L):
        if x not in wheels and a[13, x, 3] > 0:
            px(a, x, 13, BODY_S2)
    # 门把手
    px(a, 22, 7, BODY_S2)
    px(a, 23, 7, BODY_S2)

    # 前鼻：前灯 + 保险杠
    rect(a, 0, 7, 0, 15, TRIM_D)
    for x in (1, 2, 3):
        px(a, x, 6, HEAD_L)
        px(a, x, 7, HEAD_L)
    px(a, 2, 6, HEAD_H)
    for x in (1, 2, 3):
        for y in range(8, 13):
            px(a, x, y, TRIM_M)
        for y in range(13, 16):
            px(a, x, y, TRIM_D)

    # 尾灯（列 42-43，行 5-6）+ 后保险杠
    rect(a, 42, 5, 43, 6, TAIL)
    for y in range(7, 9):
        px(a, 43, y, TRIM_L)
    for y in range(9, 13):
        px(a, 43, y, TRIM_M)
    for y in range(13, 16):
        px(a, 43, y, TRIM_D)

    # 车轮（7x7，胎 + 辋 + 毂）
    for x0 in (8, 30):
        for x in range(x0, x0 + 7):
            for y in range(9, 16):
                px(a, x, y, TIRE)
        for x in range(x0 + 2, x0 + 5):
            for y in range(11, 14):
                px(a, x, y, RIM_M)
        px(a, x0 + 3, 12, RIM_H)
    return a


# ---------------------------------------------------------------- FRONT 正视
def _wheels_fb(a):
    """FRONT/BACK 共用车轮：列 0-5 / 18-23，行 9-15（6 宽 x 7 高）。"""
    for x0 in (0, 18):
        for x in range(x0, x0 + 6):
            for y in range(9, 16):
                px(a, x, y, TIRE)
        for x in range(x0 + 1, x0 + 5):
            for y in range(11, 14):
                px(a, x, y, RIM_M)
        px(a, x0 + 2, 12, RIM_H)


def draw_front():
    """16 行(0=顶 → 15=地面) x 24 列。"""
    a = np.zeros((H, W, 4), np.uint8)
    rect(a, 6, 0, 17, 0, BODY_S0)                       # 车顶沿
    rect(a, 5, 1, 18, 1, BODY_S1)                       # 车顶
    paint_glass(a, [(y, 6, 17) for y in (2, 3, 4)],     # 前风挡
                [(9, 2), (10, 2), (11, 3)])
    for y in (2, 3, 4):                                 # A 柱
        px(a, 5, y, BODY_S1)
        px(a, 18, y, BODY_S1)
    rect(a, 3, 5, 20, 5, BODY_S0)                       # 引擎盖前沿
    rect(a, 0, 6, 23, 13, BODY_S1)                      # 车身/叶子板
    rect(a, 1, 6, 5, 7, HEAD_L)                         # 前灯
    rect(a, 18, 6, 22, 7, HEAD_L)
    for x in (2, 3, 20, 21):
        px(a, x, 6, HEAD_H)
    rect(a, 7, 6, 16, 7, GRILLE)                        # 格栅
    px(a, 9, 7, RIM_M)
    px(a, 14, 7, RIM_M)
    rect(a, 0, 8, 23, 8, TRIM_L)                        # 保险杠
    rect(a, 0, 9, 23, 10, TRIM_M)
    rect(a, 0, 11, 23, 13, TRIM_D)
    rect(a, 10, 9, 13, 10, PLATE)                       # 车牌
    px(a, 11, 9, GRILLE)
    px(a, 12, 10, GRILLE)
    rect(a, 2, 14, 21, 14, TRIM_D)                      # 保险杠下唇
    rect(a, 6, 15, 17, 15, GRILLE)                      # 车底影
    _wheels_fb(a)
    return a


# ---------------------------------------------------------------- BACK 背视
def draw_back():
    """16 行 x 24 列，从车尾看（x 与 TOP 列镜像，本车左右对称）。"""
    a = np.zeros((H, W, 4), np.uint8)
    rect(a, 6, 0, 17, 0, BODY_S0)
    rect(a, 5, 1, 18, 1, BODY_S1)
    paint_glass(a, [(y, 6, 17) for y in (2, 3, 4)],     # 尾门大玻璃
                [(10, 2), (11, 2), (12, 3)])
    for y in (2, 3, 4):
        px(a, 5, y, BODY_S1)
        px(a, 18, y, BODY_S1)
    rect(a, 3, 5, 20, 5, BODY_S0)                       # 尾门沿
    rect(a, 3, 5, 5, 5, TAIL)                           # 尾灯（行 5-6）
    rect(a, 18, 5, 20, 5, TAIL)
    rect(a, 0, 6, 23, 13, BODY_S1)                      # 车身
    rect(a, 3, 6, 5, 6, TAIL)
    rect(a, 18, 6, 20, 6, TAIL)
    px(a, 11, 6, BODY_S2)                               # 车标
    px(a, 12, 6, BODY_S2)
    rect(a, 0, 7, 23, 7, TRIM_L)                        # 保险杠
    rect(a, 0, 8, 23, 9, TRIM_M)
    rect(a, 0, 10, 23, 13, TRIM_D)
    rect(a, 10, 8, 13, 9, PLATE)
    px(a, 11, 8, GRILLE)
    px(a, 12, 9, GRILLE)
    rect(a, 2, 14, 21, 14, TRIM_D)
    rect(a, 6, 15, 17, 15, GRILLE)
    _wheels_fb(a)
    return a


# ---------------------------------------------------------------- 描边 + 拼版
def outline(view):
    """在视图外围补 1px 深色描边（切片器会剥掉它，取内邻色）。"""
    h, w = view.shape[:2]
    a = np.zeros((h + 2, w + 2, 4), np.uint8)
    a[1:-1, 1:-1] = view
    m = a[..., 3] > 0
    pad = np.pad(m, 1)
    neigh = (pad[:-2, 1:-1] | pad[2:, 1:-1] | pad[1:-1, :-2] | pad[1:-1, 2:]
             | pad[:-2, :-2] | pad[:-2, 2:] | pad[2:, :-2] | pad[2:, 2:])
    ring = (~m) & neigh
    a[ring, 0:3] = OUTLINE
    a[ring, 3] = 255
    return a


def main():
    views = [outline(draw_top()), outline(draw_side()), outline(draw_front()), outline(draw_back())]
    names = ("TOP", "SIDE", "FRONT", "BACK")
    ups = [Image.fromarray(v).resize((v.shape[1] * SCALE, v.shape[0] * SCALE), Image.NEAREST)
           for v in views]
    for name, v in zip(names, views):
        ys, xs = np.nonzero(v[..., 3])
        assert ys.min() == 0 and ys.max() == v.shape[0] - 1, f"{name} 竖直方向未顶满（bbox 会缩）"
        assert xs.min() == 0 and xs.max() == v.shape[1] - 1, f"{name} 水平方向未顶满（bbox 会缩）"
        print(f"{name:5s} {v.shape[1]}x{v.shape[0]} (含描边)")
    assert views[0].shape[:2] == (46, 26)
    assert views[1].shape[:2] == (18, 46)
    assert views[2].shape[:2] == (18, 26)
    assert views[3].shape[:2] == (18, 26)

    total_w = MARGIN * 2 + sum(u.width for u in ups) + GAP * 3
    total_h = MARGIN * 2 + max(u.height for u in ups)
    sheet = Image.new("RGB", (total_w, total_h), (255, 255, 255))
    x = MARGIN
    for u in ups:
        sheet.paste(u, (x, (total_h - u.height) // 2), u)
        x += u.width + GAP

    out = Path(__file__).with_name("views.png")
    sheet.save(out)
    print(f"sheet  {total_w}x{total_h} (8x) -> {out}")
    print("下一步（切片）：")
    print("  python3 src/vendor/sprite-stacking/skills/sprite-stacking/scripts/views_to_slices.py \\")
    print("      src/assets/sprite-stack/rally-car/views.png src/assets/sprite-stack/rally-car/slices.png \\")
    print("      --slices 18 --preview src/assets/sprite-stack/rally-car/check.png \\")
    print("      --html src/assets/sprite-stack/rally-car/viewer.html")


if __name__ == "__main__":
    main()
