# rally-car — sprite-stacking 四面图示例素材

一辆红色拉力小车的正交四视图，供 `src/vendor/sprite-stacking`（visual-hull 切片器）与
画布里的 **SpriteStackNode** 使用：上传 `views.png` → carve 成 18 层切片 → 透明背景旋转 WebM。

## 文件

| 文件 | 说明 |
|------|------|
| `views.png` | 四面图 sheet（1184×416，8× NEAREST 放大，纯白底）。从左到右：TOP / SIDE / FRONT / BACK |
| `make_views.py` | 确定性生成器（PIL + numpy 手绘像素，无 AI 参与）。规格内芯 L44×W24×H16，21 色调色板 |
| `slices.png` | 切片条（18 片 × 26×46），由 views_to_slices.py 生成 |
| `check.png` | 35/135/225/315° 渲染检查图 |
| `viewer.html` | 自带旋转预览器（浏览器直接打开） |

## 方向约定（与 SKILL.md 一致）

- **TOP**：车头朝画面**下方**（前灯在最底行，尾灯在顶部）
- **SIDE**：车头朝**左**（前灯在左端）
- **FRONT / BACK**：高度行号直接对应，宽度列与 TOP 列对齐

即“阅读顺序”布局：四视图从左到右依次为 top / side / front / back。

## 重新生成 / 切片

```bash
# 1) 重新生成四面图（确定性，每次输出相同）
python3 src/assets/sprite-stack/rally-car/make_views.py

# 2) 切片 + 预览 + viewer
python3 src/vendor/sprite-stacking/skills/sprite-stacking/scripts/views_to_slices.py \
    src/assets/sprite-stack/rally-car/views.png \
    src/assets/sprite-stack/rally-car/slices.png \
    --slices 18 \
    --preview src/assets/sprite-stack/rally-car/check.png \
    --html src/assets/sprite-stack/rally-car/viewer.html
```

## 在画布中使用

1. 添加一个 SpriteStack 节点；
2. 上传 `views.png`；
3. carve 参数建议：`slices: 18`（= 原生高度，本素材已按 18 层验证）、其余默认
   （`topNose/sideNose: auto` 会自动识别为 down/left；`shade: 0.2`、`colours: 24`）。

## 已通过的核验（2026-11-29）

- **视图互锁**：4 个连通分量 bbox 8× 解码 = 26×46 / 46×18 / 26×18 / 26×18，与设计完全一致；
  方向标记（前灯/尾灯/格栅/车牌/车轮）逐视图就位，无空洞缺块。
- **切片**：18 slices of 26×46，无 thin_runs（1px 细件）警告；
  层序正确——z0-3 胎黑接地、z9-10 前灯黄、z12-14 玻璃带、z15-17 车顶红+条纹。
- **渲染**：0/90/180/270° 程序化断言（前灯方位随角度正确翻转、轮胎居下、玻璃可见）
  + 35/135/225/315° 帧目检（ASCII 像素映射）：车身/玻璃舱/双条纹/黄前灯/黑胎灰辋/投影/描边齐全。

调色板要点：hue-shift 红（S3→S0 四档车漆）、冷蓝三层玻璃、灰系保险杠三档、黄前灯、
橙尾灯、奶油+白车顶双条纹、深胎灰辋。设计规格与逐部件坐标见 `make_views.py` 内注释。
