import type { GridConfig, SpriteAction } from '../types/sprite';

export const DEFAULT_GRID: GridConfig = { cols: 8, rows: 6 };

export const DEFAULT_ACTIONS: SpriteAction[] = [
  {
    id: 'act_idle',
    name: '待机',
    binding: 'idle',
    startFrame: 0,
    endFrame: 3,
    fps: 6,
    loop: true,
    flipX: false,
  },
  {
    id: 'act_walk_down',
    name: '向下行走',
    binding: 'move_down',
    startFrame: 8,
    endFrame: 15,
    fps: 10,
    loop: true,
    flipX: false,
  },
  {
    id: 'act_walk_up',
    name: '向上行走',
    binding: 'move_up',
    startFrame: 16,
    endFrame: 23,
    fps: 10,
    loop: true,
    flipX: false,
  },
  {
    id: 'act_walk_right',
    name: '向右行走',
    binding: 'move_right',
    startFrame: 24,
    endFrame: 31,
    fps: 10,
    loop: true,
    flipX: false,
  },
  {
    id: 'act_walk_left',
    name: '向左行走',
    binding: 'move_left',
    startFrame: 24,
    endFrame: 31,
    fps: 10,
    loop: true,
    flipX: true,
  },
  {
    id: 'act_jump',
    name: '跳跃',
    binding: 'jump',
    startFrame: 4,
    endFrame: 7,
    fps: 8,
    loop: false,
    flipX: false,
  },
  {
    id: 'act_skill_j',
    name: '弧光斩',
    binding: 'skill',
    hotkey: 'j',
    startFrame: 32,
    endFrame: 39,
    fps: 14,
    loop: false,
    flipX: false,
  },
  {
    id: 'act_skill_k',
    name: '瞬步冲刺',
    binding: 'skill',
    hotkey: 'k',
    startFrame: 40,
    endFrame: 43,
    fps: 14,
    loop: false,
    flipX: false,
  },
  {
    id: 'act_skill_l',
    name: '星环爆发',
    binding: 'skill',
    hotkey: 'l',
    startFrame: 44,
    endFrame: 47,
    fps: 12,
    loop: false,
    flipX: false,
  },
];

/**
 * Generates a crisp 512x384 (8x6 cells of 64x64) pixel-art character sprite sheet
 * via HTML5 Canvas so the default workbench has zero drift and crystal-clear animations.
 */
export function generateDefaultSpriteSheetDataUrl(): {
  src: string;
  width: number;
  height: number;
} {
  const cols = 8;
  const rows = 6;
  const cellSize = 64;
  const width = cols * cellSize;
  const height = rows * cellSize;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { src: '', width, height };
  }

  ctx.imageSmoothingEnabled = false;

  // Pixel helper on a 32x32 logical grid inside each 64x64 cell (scale = 2px)
  const drawFrame = (
    col: number,
    row: number,
    fn: (px: (x: number, y: number, w: number, h: number, color: string) => void) => void
  ) => {
    const ox = col * cellSize;
    const oy = row * cellSize;
    const px = (x: number, y: number, w: number, h: number, color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(ox + Math.round(x) * 2, oy + Math.round(y) * 2, Math.round(w) * 2, Math.round(h) * 2);
    };
    fn(px);
  };

  // Palette: crisp royal blue & white cyber-knight
  const C = {
    outline: '#0F172A',
    navy: '#1E3A8A',
    blue: '#2563EB',
    sky: '#60A5FA',
    ice: '#DBEAFE',
    white: '#F8FAFC',
    silver: '#CBD5E1',
    skin: '#FDE68A',
    visor: '#38BDF8',
    blade: '#E0F2FE',
    bladeGlow: '#3B82F6',
    shadow: 'rgba(15, 23, 42, 0.2)',
  };

  const drawShadow = (
    px: (x: number, y: number, w: number, h: number, color: string) => void,
    cx = 16,
    w = 10
  ) => {
    px(cx - Math.floor(w / 2), 28, w, 2, C.shadow);
  };

  // Helper to draw front-facing character
  const drawFrontChar = (
    px: (x: number, y: number, w: number, h: number, color: string) => void,
    bobY: number,
    leftLegY: number,
    rightLegY: number,
    armSwing: number,
    capeWave: number,
    visorBlink = false
  ) => {
    drawShadow(px, 16, 12);

    // Cape behind
    px(10 + capeWave, 15 + bobY, 12, 9, C.navy);
    px(11 + capeWave, 16 + bobY, 10, 7, C.blue);

    // Legs
    px(12, 23 + leftLegY, 3, 5 - Math.max(0, leftLegY), C.navy);
    px(17, 23 + rightLegY, 3, 5 - Math.max(0, rightLegY), C.navy);
    px(12, 27 + Math.min(0, leftLegY), 3, 2, C.outline);
    px(17, 27 + Math.min(0, rightLegY), 3, 2, C.outline);

    // Torso armor (white + blue core)
    px(11, 14 + bobY, 10, 10, C.outline);
    px(12, 15 + bobY, 8, 8, C.white);
    px(13, 16 + bobY, 6, 4, C.blue);
    px(15, 17 + bobY, 2, 2, C.ice);
    px(12, 21 + bobY, 8, 2, C.silver);

    // Arms
    px(9, 15 + bobY + armSwing, 2, 6, C.outline);
    px(9, 16 + bobY + armSwing, 2, 4, C.sky);
    px(21, 15 + bobY - armSwing, 2, 6, C.outline);
    px(21, 16 + bobY - armSwing, 2, 4, C.sky);

    // Helmet / Head
    px(10, 5 + bobY, 12, 10, C.outline);
    px(11, 6 + bobY, 10, 8, C.white);
    px(11, 6 + bobY, 10, 2, C.blue);
    // Crest
    px(15, 3 + bobY, 2, 3, C.sky);
    // Visor
    px(12, 9 + bobY, 8, 3, C.outline);
    px(13, 10 + bobY, 6, 2, visorBlink ? C.white : C.visor);
    px(14, 10 + bobY, 2, 1, C.ice);
  };

  // Helper to draw back-facing character
  const drawBackChar = (
    px: (x: number, y: number, w: number, h: number, color: string) => void,
    bobY: number,
    leftLegY: number,
    rightLegY: number,
    capeWave: number
  ) => {
    drawShadow(px, 16, 12);

    // Legs
    px(12, 23 + leftLegY, 3, 5 - Math.max(0, leftLegY), C.navy);
    px(17, 23 + rightLegY, 3, 5 - Math.max(0, rightLegY), C.navy);
    px(12, 27 + Math.min(0, leftLegY), 3, 2, C.outline);
    px(17, 27 + Math.min(0, rightLegY), 3, 2, C.outline);

    // Shoulders
    px(10, 14 + bobY, 12, 4, C.outline);
    px(11, 15 + bobY, 10, 3, C.white);

    // Flowing Cape
    px(10 + capeWave, 16 + bobY, 12, 9, C.outline);
    px(11 + capeWave, 16 + bobY, 10, 8, C.blue);
    px(13 + capeWave, 17 + bobY, 6, 5, C.sky);

    // Back of Helmet
    px(10, 5 + bobY, 12, 10, C.outline);
    px(11, 6 + bobY, 10, 8, C.white);
    px(11, 6 + bobY, 10, 3, C.blue);
    px(15, 3 + bobY, 2, 4, C.sky);
  };

  // Helper to draw right-facing side character
  const drawSideChar = (
    px: (x: number, y: number, w: number, h: number, color: string) => void,
    bobY: number,
    stride: number,
    capeTrail: number,
    leaning = 0
  ) => {
    drawShadow(px, 16, 12);

    // Trailing cape
    px(7 - capeTrail, 15 + bobY, 6 + capeTrail, 8, C.navy);
    px(8 - capeTrail, 16 + bobY, 5 + capeTrail, 6, C.blue);

    // Back leg
    px(14 - stride, 23, 3, 5, C.navy);
    px(14 - stride, 27, 4, 2, C.outline);

    // Front leg
    px(15 + stride, 23, 3, 5, C.blue);
    px(15 + stride, 27, 4, 2, C.outline);

    // Torso
    px(12 + leaning, 14 + bobY, 8, 10, C.outline);
    px(13 + leaning, 15 + bobY, 6, 8, C.white);
    px(15 + leaning, 16 + bobY, 4, 4, C.blue);

    // Arm
    px(14 + leaning - Math.round(stride * 0.6), 16 + bobY, 4, 5, C.outline);
    px(15 + leaning - Math.round(stride * 0.6), 17 + bobY, 2, 3, C.sky);

    // Head facing right
    px(11 + leaning, 5 + bobY, 11, 10, C.outline);
    px(12 + leaning, 6 + bobY, 9, 8, C.white);
    px(12 + leaning, 6 + bobY, 9, 2, C.blue);
    px(14 + leaning, 3 + bobY, 3, 3, C.sky);
    // Side visor facing right
    px(17 + leaning, 9 + bobY, 5, 3, C.outline);
    px(18 + leaning, 10 + bobY, 4, 2, C.visor);
    px(19 + leaning, 10 + bobY, 2, 1, C.ice);
  };

  // ROW 0: Idle (0..3) + Jump sequence (4..7)
  for (let i = 0; i < 4; i++) {
    drawFrame(i, 0, (px) => {
      const bob = i === 1 || i === 2 ? 1 : 0;
      const cape = i % 2 === 0 ? 0 : -1;
      const blink = i === 3;
      drawFrontChar(px, bob, 0, 0, 0, cape, blink);
    });
  }

  // Jump frames: 4=crouch takeoff, 5=rise arms up, 6=airborne apex, 7=landing cushion
  const jumpConfigs = [
    { bob: 2, legL: 1, legR: 1, arm: 1, boost: false, dust: true },
    { bob: -3, legL: -2, legR: -1, arm: -3, boost: true, dust: false },
    { bob: -4, legL: -2, legR: -2, arm: -3, boost: true, dust: false },
    { bob: 1, legL: 0, legR: 0, arm: 1, boost: false, dust: true },
  ];
  for (let i = 0; i < 4; i++) {
    const jc = jumpConfigs[i];
    drawFrame(4 + i, 0, (px) => {
      if (jc.dust) {
        px(7, 27, 3, 2, C.ice);
        px(22, 27, 3, 2, C.ice);
      }
      drawFrontChar(px, jc.bob, jc.legL, jc.legR, jc.arm, i === 1 || i === 2 ? -1 : 0, i === 2);
      if (jc.boost) {
        // Subtle blue energy air streaks under boots
        px(12, 25, 2, 3, C.sky);
        px(18, 25, 2, 3, C.sky);
        px(13, 28, 1, 2, C.ice);
        px(18, 28, 1, 2, C.ice);
      }
    });
  }

  // ROW 1: Walk Down (8..15)
  const walkLegs = [-2, -1, 0, 1, 2, 1, 0, -1];
  for (let i = 0; i < 8; i++) {
    drawFrame(i, 1, (px) => {
      const l = walkLegs[i];
      const r = walkLegs[(i + 4) % 8];
      const bob = i % 2 === 0 ? 0 : 1;
      const arm = Math.sign(l);
      const cape = i % 4 < 2 ? 0 : 1;
      drawFrontChar(px, bob, l < 0 ? l : 0, r < 0 ? r : 0, arm, cape);
    });
  }

  // ROW 2: Walk Up (16..23)
  for (let i = 0; i < 8; i++) {
    drawFrame(i, 2, (px) => {
      const l = walkLegs[i];
      const r = walkLegs[(i + 4) % 8];
      const bob = i % 2 === 0 ? 0 : 1;
      const cape = Math.round(Math.sin((i / 8) * Math.PI * 2));
      drawBackChar(px, bob, l < 0 ? l : 0, r < 0 ? r : 0, cape);
    });
  }

  // ROW 3: Walk Right (24..31)
  const sideStrides = [0, 2, 3, 2, 0, -2, -3, -2];
  for (let i = 0; i < 8; i++) {
    drawFrame(i, 3, (px) => {
      const stride = sideStrides[i];
      const bob = Math.abs(stride) === 3 ? -1 : 0;
      const trail = 1 + (i % 3);
      drawSideChar(px, bob, stride, trail, 0);
    });
  }

  // ROW 4: Skill J - Arc Slash (32..39)
  for (let i = 0; i < 8; i++) {
    drawFrame(i, 4, (px) => {
      const lunge = i >= 2 && i <= 5 ? 2 : i === 1 ? -1 : 0;
      const bob = i >= 2 && i <= 4 ? 1 : 0;
      drawSideChar(px, bob, lunge, 2, lunge);

      // Windup blade behind
      if (i === 0 || i === 1) {
        px(7, 6 - i, 3, 10, C.bladeGlow);
        px(8, 7 - i, 1, 8, C.blade);
      }
      // Wide luminous blue energy slash arc
      if (i >= 2 && i <= 5) {
        const reach = i === 3 || i === 4 ? 1 : 0;
        px(20, 6 + (i - 2) * 2, 6 + reach * 3, 3, C.bladeGlow);
        px(22, 9 + (i - 2) * 2, 7 + reach * 2, 4, C.sky);
        px(23, 10 + (i - 2) * 2, 5 + reach * 2, 2, C.white);
        px(19, 14 + (i - 2) * 2, 8, 3, C.bladeGlow);
        if (i === 3 || i === 4) {
          px(25, 4, 4, 22, C.sky);
          px(26, 6, 2, 18, C.white);
        }
      }
      // Follow-through sparks
      if (i === 6 || i === 7) {
        px(25, 19 + (i - 6) * 2, 3, 2, C.sky);
        px(22, 22, 2, 2, C.ice);
      }
    });
  }

  // ROW 5: Skill K - Dash Burst (40..43) & Skill L - Nova Pulse (44..47)
  for (let i = 0; i < 4; i++) {
    drawFrame(i, 5, (px) => {
      // Speed afterimage streaks
      px(2, 10, 8 - i, 2, C.sky);
      px(1, 16, 10 - i, 2, C.bladeGlow);
      px(3, 22, 7 - i, 2, C.ice);
      drawSideChar(px, 1, 3, 4, 3);
      // Forward energy lance
      px(22, 14, 8, 4, C.bladeGlow);
      px(24, 15, 6, 2, C.white);
    });
  }

  for (let i = 0; i < 4; i++) {
    drawFrame(4 + i, 5, (px) => {
      const r = 4 + i * 3;
      // Expanding azure nova ring
      px(16 - r, 16 - r, r * 2, 2, C.sky);
      px(16 - r, 16 + r - 2, r * 2, 2, C.sky);
      px(16 - r, 16 - r, 2, r * 2, C.bladeGlow);
      px(16 + r - 2, 16 - r, 2, r * 2, C.bladeGlow);
      // Character levitating slightly during nova cast
      drawFrontChar(px, -2 + (i === 3 ? 2 : 0), 0, 0, -2, 0, true);
      // Corner sparks
      px(16 - r + 2, 16 - r + 2, 2, 2, C.white);
      px(16 + r - 4, 16 + r - 4, 2, 2, C.white);
    });
  }

  return {
    src: canvas.toDataURL('image/png'),
    width,
    height,
  };
}

/**
 * Sample Godot 4 SpriteFrames (.tres) text matching the built-in 512x384 sheet
 * so users can immediately test the real Godot parser pipeline.
 */
export const SAMPLE_GODOT_TRES = `[gd_resource type="SpriteFrames" load_steps=20 format=3]

[ext_resource type="Texture2D" path="res://assets/azure_knight.png" id="1_knight"]

[sub_resource type="AtlasTexture" id="AtlasTexture_i0"]
atlas = ExtResource("1_knight")
region = Rect2(0, 0, 64, 64)

[sub_resource type="AtlasTexture" id="AtlasTexture_i1"]
atlas = ExtResource("1_knight")
region = Rect2(64, 0, 64, 64)

[sub_resource type="AtlasTexture" id="AtlasTexture_i2"]
atlas = ExtResource("1_knight")
region = Rect2(128, 0, 64, 64)

[sub_resource type="AtlasTexture" id="AtlasTexture_i3"]
atlas = ExtResource("1_knight")
region = Rect2(192, 0, 64, 64)

[sub_resource type="AtlasTexture" id="AtlasTexture_wd0"]
atlas = ExtResource("1_knight")
region = Rect2(0, 64, 64, 64)

[sub_resource type="AtlasTexture" id="AtlasTexture_wd1"]
atlas = ExtResource("1_knight")
region = Rect2(64, 64, 64, 64)

[sub_resource type="AtlasTexture" id="AtlasTexture_wd2"]
atlas = ExtResource("1_knight")
region = Rect2(128, 64, 64, 64)

[sub_resource type="AtlasTexture" id="AtlasTexture_wd3"]
atlas = ExtResource("1_knight")
region = Rect2(192, 64, 64, 64)

[sub_resource type="AtlasTexture" id="AtlasTexture_wr0"]
atlas = ExtResource("1_knight")
region = Rect2(0, 192, 64, 64)

[sub_resource type="AtlasTexture" id="AtlasTexture_wr1"]
atlas = ExtResource("1_knight")
region = Rect2(64, 192, 64, 64)

[sub_resource type="AtlasTexture" id="AtlasTexture_wr2"]
atlas = ExtResource("1_knight")
region = Rect2(128, 192, 64, 64)

[sub_resource type="AtlasTexture" id="AtlasTexture_wr3"]
atlas = ExtResource("1_knight")
region = Rect2(192, 192, 64, 64)

[sub_resource type="AtlasTexture" id="AtlasTexture_sl0"]
atlas = ExtResource("1_knight")
region = Rect2(0, 256, 64, 64)

[sub_resource type="AtlasTexture" id="AtlasTexture_sl1"]
atlas = ExtResource("1_knight")
region = Rect2(128, 256, 64, 64)

[sub_resource type="AtlasTexture" id="AtlasTexture_sl2"]
atlas = ExtResource("1_knight")
region = Rect2(192, 256, 64, 64)

[sub_resource type="AtlasTexture" id="AtlasTexture_sl3"]
atlas = ExtResource("1_knight")
region = Rect2(256, 256, 64, 64)

[resource]
animations = [{
"frames": [{
"duration": 1.0,
"texture": SubResource("AtlasTexture_i0")
}, {
"duration": 1.0,
"texture": SubResource("AtlasTexture_i1")
}, {
"duration": 1.0,
"texture": SubResource("AtlasTexture_i2")
}, {
"duration": 1.0,
"texture": SubResource("AtlasTexture_i3")
}],
"loop": true,
"name": &"idle",
"speed": 6.0
}, {
"frames": [{
"duration": 1.0,
"texture": SubResource("AtlasTexture_wd0")
}, {
"duration": 1.0,
"texture": SubResource("AtlasTexture_wd1")
}, {
"duration": 1.0,
"texture": SubResource("AtlasTexture_wd2")
}, {
"duration": 1.0,
"texture": SubResource("AtlasTexture_wd3")
}],
"loop": true,
"name": &"walk_down",
"speed": 10.0
}, {
"frames": [{
"duration": 1.0,
"texture": SubResource("AtlasTexture_wr0")
}, {
"duration": 1.0,
"texture": SubResource("AtlasTexture_wr1")
}, {
"duration": 1.0,
"texture": SubResource("AtlasTexture_wr2")
}, {
"duration": 1.0,
"texture": SubResource("AtlasTexture_wr3")
}],
"loop": true,
"name": &"walk_right",
"speed": 10.0
}, {
"frames": [{
"duration": 1.0,
"texture": SubResource("AtlasTexture_sl0")
}, {
"duration": 1.0,
"texture": SubResource("AtlasTexture_sl1")
}, {
"duration": 1.0,
"texture": SubResource("AtlasTexture_sl2")
}, {
"duration": 1.0,
"texture": SubResource("AtlasTexture_sl3")
}],
"loop": false,
"name": &"slash",
"speed": 14.0
}]
`;

/**
 * Sample Unity TextureImporter (.png.meta) YAML matching the 512x384 sheet
 * (note Unity uses bottom-left Y coordinates: y = 384 - topY - 64).
 */
export const SAMPLE_UNITY_META = `fileFormatVersion: 2
guid: 8a1234567890abcdef1234567890abcd
TextureImporter:
  spriteMode: 2
  spritePixelsToUnits: 64
  spriteSheet:
    serializedVersion: 2
    sprites:
    - serializedVersion: 2
      name: knight_idle_0
      rect: {x: 0, y: 320, width: 64, height: 64}
    - serializedVersion: 2
      name: knight_idle_1
      rect: {x: 64, y: 320, width: 64, height: 64}
    - serializedVersion: 2
      name: knight_idle_2
      rect: {x: 128, y: 320, width: 64, height: 64}
    - serializedVersion: 2
      name: knight_idle_3
      rect: {x: 192, y: 320, width: 64, height: 64}
    - serializedVersion: 2
      name: knight_walk_up_0
      rect: {x: 0, y: 192, width: 64, height: 64}
    - serializedVersion: 2
      name: knight_walk_up_1
      rect: {x: 64, y: 192, width: 64, height: 64}
    - serializedVersion: 2
      name: knight_walk_up_2
      rect: {x: 128, y: 192, width: 64, height: 64}
    - serializedVersion: 2
      name: knight_walk_up_3
      rect: {x: 192, y: 192, width: 64, height: 64}
    - serializedVersion: 2
      name: knight_walk_right_0
      rect: {x: 0, y: 128, width: 64, height: 64}
    - serializedVersion: 2
      name: knight_walk_right_1
      rect: {x: 64, y: 128, width: 64, height: 64}
    - serializedVersion: 2
      name: knight_walk_right_2
      rect: {x: 128, y: 128, width: 64, height: 64}
    - serializedVersion: 2
      name: knight_walk_right_3
      rect: {x: 192, y: 128, width: 64, height: 64}
    - serializedVersion: 2
      name: knight_nova_0
      rect: {x: 256, y: 0, width: 64, height: 64}
    - serializedVersion: 2
      name: knight_nova_1
      rect: {x: 320, y: 0, width: 64, height: 64}
    - serializedVersion: 2
      name: knight_nova_2
      rect: {x: 384, y: 0, width: 64, height: 64}
    - serializedVersion: 2
      name: knight_nova_3
      rect: {x: 448, y: 0, width: 64, height: 64}
`;
