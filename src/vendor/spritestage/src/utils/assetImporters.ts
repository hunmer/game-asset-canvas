import type {
  ActionBinding,
  AtlasFrame,
  GridConfig,
  ParsedAssetPack,
  SpriteAction,
} from '../types/sprite';

const DEFAULT_SKILL_KEYS = ['j', 'k', 'l', 'u', 'i', 'o', 'q', 'e'];

interface DiagonalNameDef {
  binding: 'move_up_left' | 'move_up_right' | 'move_down_left' | 'move_down_right';
  vertical: RegExp;
  horizontal: RegExp;
  exact: RegExp;
}

/**
 * Diagonal walk-name patterns, tested BEFORE the axis rules so names like
 * "walk_up_left" / "upleft" / "north_west" / "左上走" resolve to the diagonal
 * binding instead of being swallowed by the plain up/left matchers.
 */
const DIAGONAL_NAME_DEFS: DiagonalNameDef[] = [
  {
    binding: 'move_up_left',
    vertical: /(up|north|上)/,
    horizontal: /(left|west|左)/,
    exact: /^(up_?left|upleft|move_up_left|walk_up_?left|run_up_?left|north_?west|northwest|nw|左上)$/,
  },
  {
    binding: 'move_up_right',
    vertical: /(up|north|上)/,
    horizontal: /(right|east|右)/,
    exact: /^(up_?right|upright|move_up_right|walk_up_?right|run_up_?right|north_?east|northeast|ne|右上)$/,
  },
  {
    binding: 'move_down_left',
    vertical: /(down|south|下)/,
    horizontal: /(left|west|左)/,
    exact: /^(down_?left|downleft|move_down_left|walk_down_?left|run_down_?left|south_?west|southwest|sw|左下)$/,
  },
  {
    binding: 'move_down_right',
    vertical: /(down|south|下)/,
    horizontal: /(right|east|右)/,
    exact: /^(down_?right|downright|move_down_right|walk_down_?right|run_down_?right|south_?east|southeast|se|右下)$/,
  },
];

/**
 * Automatically infer movement/idle/skill binding from an animation name.
 */
export function inferBindingFromName(
  name: string,
  usedBindings: Set<ActionBinding>,
  usedSkillKeys: Set<string>
): { binding: ActionBinding; hotkey?: string; loop: boolean; flipX: boolean } {
  const lower = name.toLowerCase().trim();

  if (/(idle|stand|wait|breath|待机)/.test(lower) && !usedBindings.has('idle')) {
    usedBindings.add('idle');
    return { binding: 'idle', loop: true, flipX: false };
  }

  // Diagonal bindings first (see DIAGONAL_NAME_DEFS comment)
  for (const def of DIAGONAL_NAME_DEFS) {
    const bothAxes = def.vertical.test(lower) && def.horizontal.test(lower);
    const looksLikeMove = /(walk|run|move|行|走|移)/.test(lower);
    if ((bothAxes && looksLikeMove) || def.exact.test(lower)) {
      if (!usedBindings.has(def.binding)) {
        usedBindings.add(def.binding);
        return { binding: def.binding, loop: true, flipX: false };
      }
    }
  }

  if (/(up|north|back|上)/.test(lower) && /(walk|run|move|行|走|移)/.test(lower) && !usedBindings.has('move_up')) {
    usedBindings.add('move_up');
    return { binding: 'move_up', loop: true, flipX: false };
  }
  if (/^(up|move_up|walk_up|run_up)$/.test(lower) && !usedBindings.has('move_up')) {
    usedBindings.add('move_up');
    return { binding: 'move_up', loop: true, flipX: false };
  }

  if (/(down|south|front|下)/.test(lower) && /(walk|run|move|行|走|移)/.test(lower) && !usedBindings.has('move_down')) {
    usedBindings.add('move_down');
    return { binding: 'move_down', loop: true, flipX: false };
  }
  if (/^(down|move_down|walk_down|run_down)$/.test(lower) && !usedBindings.has('move_down')) {
    usedBindings.add('move_down');
    return { binding: 'move_down', loop: true, flipX: false };
  }

  if (/(left|west|左)/.test(lower) && /(walk|run|move|行|走|移)/.test(lower) && !usedBindings.has('move_left')) {
    usedBindings.add('move_left');
    return { binding: 'move_left', loop: true, flipX: false };
  }
  if (/^(left|move_left|walk_left|run_left)$/.test(lower) && !usedBindings.has('move_left')) {
    usedBindings.add('move_left');
    return { binding: 'move_left', loop: true, flipX: false };
  }

  if (/(right|east|side|右|walk|run|move|行|走)/.test(lower) && !usedBindings.has('move_right')) {
    usedBindings.add('move_right');
    return { binding: 'move_right', loop: true, flipX: false };
  }

  if (/(jump|hop|leap|跳)/.test(lower) && !usedBindings.has('jump')) {
    usedBindings.add('jump');
    return { binding: 'jump', loop: false, flipX: false };
  }

  // Otherwise assign a skill hotkey
  const nextKey = DEFAULT_SKILL_KEYS.find((k) => !usedSkillKeys.has(k)) ?? 'j';
  usedSkillKeys.add(nextKey);
  return { binding: 'skill', hotkey: nextKey, loop: false, flipX: false };
}

/**
 * Infer a uniform grid if atlas frames share identical dimensions on a regular grid.
 */
export function inferUniformGrid(
  frames: AtlasFrame[],
  imageWidth?: number,
  imageHeight?: number
): GridConfig | undefined {
  if (frames.length === 0) return undefined;
  const firstW = frames[0].w;
  const firstH = frames[0].h;
  if (firstW <= 0 || firstH <= 0) return undefined;

  const uniformSize = frames.every((f) => f.w === firstW && f.h === firstH);
  if (!uniformSize) return undefined;

  const maxRight = Math.max(...frames.map((f) => f.x + f.w));
  const maxBottom = Math.max(...frames.map((f) => f.y + f.h));
  const totalW = imageWidth && imageWidth >= maxRight ? imageWidth : maxRight;
  const totalH = imageHeight && imageHeight >= maxBottom ? imageHeight : maxBottom;

  const cols = Math.max(1, Math.round(totalW / firstW));
  const rows = Math.max(1, Math.round(totalH / firstH));
  return { cols, rows };
}

/**
 * Parse Godot 3 / Godot 4 SpriteFrames (.tres) text resource files.
 */
export function parseGodotTres(
  content: string,
  fileName = 'godot_character.tres'
): ParsedAssetPack {
  // 1. Extract optional texture filename from [ext_resource ...]
  let referencedTextureName: string | undefined;
  const extMatch = content.match(/\[ext_resource[^\]]*path="([^"]+)"[^\]]*\]/);
  if (extMatch) {
    const rawPath = extMatch[1];
    referencedTextureName = rawPath.split('/').pop();
  }

  // 2. Parse [sub_resource type="AtlasTexture" id=...] blocks
  const subResourceMap = new Map<string, AtlasFrame>();
  const subBlockRegex =
    /\[sub_resource\s+type="AtlasTexture"\s+id=("([^"]+)"|([^\s\]]+))\]([\s\S]*?)(?=\n\[|$)/g;

  let match: RegExpExecArray | null;
  while ((match = subBlockRegex.exec(content)) !== null) {
    const id = (match[2] ?? match[3] ?? '').trim();
    const body = match[4] ?? '';
    const rectMatch = body.match(
      /region\s*=\s*Rect2\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)/
    );
    if (id && rectMatch) {
      subResourceMap.set(id, {
        x: Math.round(Number(rectMatch[1])),
        y: Math.round(Number(rectMatch[2])),
        w: Math.round(Number(rectMatch[3])),
        h: Math.round(Number(rectMatch[4])),
        name: id,
      });
    }
  }

  // 3. Parse animations = [ { ... }, { ... } ]
  const atlasFrames: AtlasFrame[] = [];
  const actions: SpriteAction[] = [];
  const usedBindings = new Set<ActionBinding>();
  const usedSkillKeys = new Set<string>();

  const animStartIdx = content.indexOf('animations = [');
  if (animStartIdx !== -1) {
    const animSection = content.slice(animStartIdx);
    // Split individual animation dictionary objects at top-level `{ ... }` within animations = [ ... ]
    const animBlocks = extractTopLevelObjects(animSection);

    animBlocks.forEach((block, idx) => {
      const nameMatch = block.match(/"name"\s*:\s*&?"([^"]+)"/);
      const loopMatch = block.match(/"loop"\s*:\s*(true|false)/);
      const speedMatch = block.match(/"speed"\s*:\s*([0-9.]+)/);

      const animName = nameMatch ? nameMatch[1] : `anim_${idx + 1}`;
      const fps = speedMatch ? Math.max(1, Math.round(Number(speedMatch[1]))) : 10;

      // Extract SubResource("id") or SubResource( id ) references inside frames
      const subRefs: string[] = [];
      const refRegex = /SubResource\(\s*"?([^"\s)]+)"?\s*\)/g;
      let refMatch: RegExpExecArray | null;
      while ((refMatch = refRegex.exec(block)) !== null) {
        subRefs.push(refMatch[1]);
      }

      if (subRefs.length === 0) return;

      const startFrame = atlasFrames.length;
      for (const refId of subRefs) {
        const frame = subResourceMap.get(refId);
        if (frame) {
          atlasFrames.push({ ...frame, name: `${animName}_${atlasFrames.length - startFrame}` });
        }
      }
      const endFrame = atlasFrames.length - 1;
      if (endFrame < startFrame) return;

      const inferred = inferBindingFromName(animName, usedBindings, usedSkillKeys);
      const explicitLoop = loopMatch ? loopMatch[1] === 'true' : inferred.loop;

      actions.push({
        id: `godot_${idx}_${animName.replace(/\W+/g, '_')}`,
        name: animName,
        binding: inferred.binding,
        hotkey: inferred.hotkey,
        startFrame,
        endFrame,
        fps,
        loop: inferred.binding === 'skill' ? explicitLoop && false : explicitLoop,
        flipX: inferred.flipX,
      });
    });
  }

  // Fallback if sub-resources exist without animations array
  if (atlasFrames.length === 0 && subResourceMap.size > 0) {
    for (const frame of subResourceMap.values()) {
      atlasFrames.push(frame);
    }
    actions.push({
      id: 'godot_default',
      name: '待机',
      binding: 'idle',
      startFrame: 0,
      endFrame: atlasFrames.length - 1,
      fps: 10,
      loop: true,
      flipX: false,
    });
  }

  return {
    format: 'godot',
    name: fileName.replace(/\.tres$/i, ''),
    atlasFrames,
    actions,
    inferredGrid: inferUniformGrid(atlasFrames),
    referencedTextureName,
  };
}

/**
 * Helper to extract top-level `{ ... }` blocks inside Godot `animations = [ ... ]`.
 */
function extractTopLevelObjects(section: string): string[] {
  const arrStart = section.indexOf('[');
  if (arrStart === -1) return [];

  const blocks: string[] = [];
  let bracketDepth = 0;
  let braceDepth = 0;
  let objStart = -1;

  for (let i = arrStart; i < section.length; i++) {
    const ch = section[i];
    if (ch === '[') {
      bracketDepth++;
    } else if (ch === ']') {
      bracketDepth--;
      if (bracketDepth === 0) break;
    } else if (ch === '{') {
      if (bracketDepth === 1 && braceDepth === 0) {
        objStart = i;
      }
      braceDepth++;
    } else if (ch === '}') {
      braceDepth--;
      if (bracketDepth === 1 && braceDepth === 0 && objStart !== -1) {
        blocks.push(section.slice(objStart, i + 1));
        objStart = -1;
      }
    }
  }

  return blocks;
}

/**
 * Parse Unity (.meta / .png.meta) TextureImporter spriteSheet definitions.
 * Converts Unity's bottom-left Y coordinate into standard Canvas top-left Y.
 */
export function parseUnityMeta(
  content: string,
  fileName = 'unity_sprite.png.meta',
  imageHeight?: number
): ParsedAssetPack {
  const rawSprites: Array<{ name: string; x: number; y: number; w: number; h: number }> = [];

  const spriteSheetIdx = content.indexOf('spriteSheet:');
  const searchRegion = spriteSheetIdx !== -1 ? content.slice(spriteSheetIdx) : content;

  // Split sprite entries starting with "- serializedVersion:" or "- name:"
  const entryRegex = /-\s+(?:serializedVersion:\s*\d+\s*\n\s*)?name:\s*([^\n]+)([\s\S]*?)(?=\n\s*-\s+(?:serializedVersion:|name:)|\n\s*outline:|\n\s*physicsShape:|$)/g;
  let match: RegExpExecArray | null;

  while ((match = entryRegex.exec(searchRegion)) !== null) {
    const rawName = match[1].trim().replace(/^['"]|['"]$/g, '');
    const body = match[2] ?? '';

    // Support both inline YAML `rect: {x: 0, y: 128, width: 64, height: 64}` and multi-line YAML
    const inlineRect = body.match(
      /rect:\s*\{[^}]*x:\s*([-\d.]+)[^}]*y:\s*([-\d.]+)[^}]*width:\s*([-\d.]+)[^}]*height:\s*([-\d.]+)[^}]*\}/
    );
    const multiRect = body.match(
      /rect:[\s\S]*?x:\s*([-\d.]+)[\s\S]*?y:\s*([-\d.]+)[\s\S]*?width:\s*([-\d.]+)[\s\S]*?height:\s*([-\d.]+)/
    );
    const rectMatch = inlineRect ?? multiRect;

    if (rectMatch) {
      rawSprites.push({
        name: rawName,
        x: Math.round(Number(rectMatch[1])),
        y: Math.round(Number(rectMatch[2])),
        w: Math.round(Number(rectMatch[3])),
        h: Math.round(Number(rectMatch[4])),
      });
    }
  }

  // Convert Unity bottom-left Y to top-left Y
  const inferredHeight =
    imageHeight && imageHeight > 0
      ? imageHeight
      : rawSprites.reduce((acc, s) => Math.max(acc, s.y + s.h), 0);

  const atlasFrames: AtlasFrame[] = rawSprites.map((s) => ({
    name: s.name,
    x: s.x,
    y: Math.max(0, inferredHeight - (s.y + s.h)),
    w: s.w,
    h: s.h,
  }));

  const actions = groupNamedFramesIntoActions(atlasFrames, 'unity');
  const referencedTextureName = fileName.replace(/\.meta$/i, '');

  return {
    format: 'unity',
    name: referencedTextureName.replace(/\.(png|jpg|jpeg|webp)$/i, ''),
    atlasFrames,
    actions,
    inferredGrid: inferUniformGrid(atlasFrames, undefined, inferredHeight),
    referencedTextureName,
  };
}

/**
 * Parse Aseprite / TexturePacker / Phaser / PixiJS Atlas JSON.
 */
export function parseAtlasJson(
  content: string,
  fileName = 'atlas.json'
): ParsedAssetPack {
  const parsed = JSON.parse(content) as {
    frames?:
      | Array<{ filename?: string; frame: { x: number; y: number; w: number; h: number } }>
      | Record<string, { frame: { x: number; y: number; w: number; h: number } }>;
    meta?: {
      image?: string;
      size?: { w: number; h: number };
      frameTags?: Array<{ name: string; from: number; to: number }>;
    };
  };

  const atlasFrames: AtlasFrame[] = [];
  if (Array.isArray(parsed.frames)) {
    parsed.frames.forEach((item, idx) => {
      if (item?.frame) {
        atlasFrames.push({
          name: item.filename ?? `frame_${idx}`,
          x: item.frame.x,
          y: item.frame.y,
          w: item.frame.w,
          h: item.frame.h,
        });
      }
    });
  } else if (parsed.frames && typeof parsed.frames === 'object') {
    Object.entries(parsed.frames).forEach(([key, val]) => {
      if (val?.frame) {
        atlasFrames.push({
          name: key,
          x: val.frame.x,
          y: val.frame.y,
          w: val.frame.w,
          h: val.frame.h,
        });
      }
    });
  }

  let actions: SpriteAction[] = [];
  if (parsed.meta?.frameTags && parsed.meta.frameTags.length > 0) {
    const usedBindings = new Set<ActionBinding>();
    const usedSkillKeys = new Set<string>();
    actions = parsed.meta.frameTags.map((tag, idx) => {
      const inferred = inferBindingFromName(tag.name, usedBindings, usedSkillKeys);
      return {
        id: `atlas_tag_${idx}_${tag.name.replace(/\W+/g, '_')}`,
        name: tag.name,
        binding: inferred.binding,
        hotkey: inferred.hotkey,
        startFrame: Math.max(0, tag.from),
        endFrame: Math.max(tag.from, tag.to),
        fps: 10,
        loop: inferred.loop,
        flipX: inferred.flipX,
      };
    });
  } else {
    actions = groupNamedFramesIntoActions(atlasFrames, 'atlas');
  }

  return {
    format: 'atlas',
    name: fileName.replace(/\.json$/i, ''),
    atlasFrames,
    actions,
    inferredGrid: inferUniformGrid(atlasFrames, parsed.meta?.size?.w, parsed.meta?.size?.h),
    referencedTextureName: parsed.meta?.image,
  };
}

/**
 * Group sequentially named sprites (e.g. hero_walk_0, hero_walk_1, hero_slash_0) into actions.
 */
function groupNamedFramesIntoActions(
  frames: AtlasFrame[],
  prefixId: string
): SpriteAction[] {
  if (frames.length === 0) return [];

  const groups: Array<{ name: string; start: number; end: number }> = [];

  frames.forEach((f, idx) => {
    const raw = (f.name ?? `anim_${idx}`).replace(/\.(png|jpg|webp)$/i, '');
    // Strip trailing frame numbers like _0, _01, -2, #3, or spaces + digits
    const groupName = raw.replace(/([_\-\s#]+)?\d+$/, '').trim() || 'default';

    const prev = groups[groups.length - 1];
    if (prev && prev.name === groupName && prev.end === idx - 1) {
      prev.end = idx;
    } else {
      groups.push({ name: groupName, start: idx, end: idx });
    }
  });

  const usedBindings = new Set<ActionBinding>();
  const usedSkillKeys = new Set<string>();

  return groups.map((g, idx) => {
    // Strip common leading asset prefix like "hero_" when naming
    const cleanName = g.name.replace(/^[a-z0-9]+_/i, '') || g.name;
    const inferred = inferBindingFromName(cleanName, usedBindings, usedSkillKeys);
    return {
      id: `${prefixId}_${idx}_${cleanName.replace(/\W+/g, '_')}`,
      name: cleanName,
      binding: inferred.binding,
      hotkey: inferred.hotkey,
      startFrame: g.start,
      endFrame: g.end,
      fps: 10,
      loop: inferred.loop,
      flipX: inferred.flipX,
    };
  });
}
