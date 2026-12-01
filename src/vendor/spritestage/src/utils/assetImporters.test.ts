import test from 'node:test';
import assert from 'node:assert/strict';
import { inferBindingFromName, parseAtlasJson, parseGodotTres, parseUnityMeta } from './assetImporters';
import type { ActionBinding } from '../types/sprite';
import { SAMPLE_GODOT_TRES, SAMPLE_UNITY_META } from './defaultSpriteSheet';

test('inferBindingFromName resolves diagonal walk names to diagonal bindings', () => {
  const fresh = (): { usedBindings: Set<ActionBinding>; usedSkillKeys: Set<string> } => ({
    usedBindings: new Set<ActionBinding>(),
    usedSkillKeys: new Set<string>(),
  });

  assert.equal(inferBindingFromName('walk_up_left', fresh().usedBindings, fresh().usedSkillKeys).binding, 'move_up_left');
  assert.equal(inferBindingFromName('run_upright', fresh().usedBindings, fresh().usedSkillKeys).binding, 'move_up_right');
  assert.equal(inferBindingFromName('move_down-left', fresh().usedBindings, fresh().usedSkillKeys).binding, 'move_down_left');
  assert.equal(inferBindingFromName('south_east walk', fresh().usedBindings, fresh().usedSkillKeys).binding, 'move_down_right');
  assert.equal(inferBindingFromName('左上走', fresh().usedBindings, fresh().usedSkillKeys).binding, 'move_up_left');
  assert.equal(inferBindingFromName('upleft', fresh().usedBindings, fresh().usedSkillKeys).binding, 'move_up_left');

  // Pure axis names must not be captured by diagonal rules
  assert.equal(inferBindingFromName('walk_up', fresh().usedBindings, fresh().usedSkillKeys).binding, 'move_up');
  assert.equal(inferBindingFromName('walk_left', fresh().usedBindings, fresh().usedSkillKeys).binding, 'move_left');
});

test('parseGodotTres parses Godot 4 SpriteFrames animations and atlas rects', () => {
  const pack = parseGodotTres(SAMPLE_GODOT_TRES, 'azure_knight.tres');
  assert.equal(pack.format, 'godot');
  assert.equal(pack.referencedTextureName, 'azure_knight.png');
  assert.equal(pack.atlasFrames.length, 16);
  assert.equal(pack.actions.length, 4);

  const [idle, walkDown, walkRight, slash] = pack.actions;
  assert.equal(idle.name, 'idle');
  assert.equal(idle.binding, 'idle');
  assert.equal(idle.startFrame, 0);
  assert.equal(idle.endFrame, 3);
  assert.equal(idle.fps, 6);

  assert.equal(walkDown.binding, 'move_down');
  assert.equal(walkRight.binding, 'move_right');
  assert.equal(slash.binding, 'skill');
  assert.equal(slash.hotkey, 'j');
  assert.equal(slash.loop, false);
});

test('parseUnityMeta parses TextureImporter sprites and flips bottom-left Y coordinates', () => {
  const pack = parseUnityMeta(SAMPLE_UNITY_META, 'azure_knight.png.meta', 384);
  assert.equal(pack.format, 'unity');
  assert.equal(pack.atlasFrames.length, 16);
  assert.equal(pack.actions.length, 4);

  // Unity y=320 with height=64 on 384px image => Canvas top-left y=0
  assert.equal(pack.atlasFrames[0].y, 0);
  // Unity y=0 with height=64 on 384px image => Canvas top-left y=320
  assert.equal(pack.atlasFrames[12].y, 320);

  assert.equal(pack.actions[0].binding, 'idle');
  assert.equal(pack.actions[1].binding, 'move_up');
  assert.equal(pack.actions[2].binding, 'move_right');
  assert.equal(pack.actions[3].binding, 'skill');
  assert.equal(pack.actions[3].hotkey, 'j');
});

test('parseAtlasJson parses Aseprite frameTags and frame rectangles', () => {
  const json = JSON.stringify({
    frames: [
      { filename: 'hero 0.ase', frame: { x: 0, y: 0, w: 32, h: 32 } },
      { filename: 'hero 1.ase', frame: { x: 32, y: 0, w: 32, h: 32 } },
      { filename: 'hero 2.ase', frame: { x: 64, y: 0, w: 32, h: 32 } },
      { filename: 'hero 3.ase', frame: { x: 96, y: 0, w: 32, h: 32 } },
    ],
    meta: {
      image: 'hero.png',
      size: { w: 128, h: 32 },
      frameTags: [
        { name: 'idle', from: 0, to: 1 },
        { name: 'jump', from: 1, to: 2 },
        { name: 'attack', from: 2, to: 3 },
      ],
    },
  });

  const pack = parseAtlasJson(json, 'hero.json');
  assert.equal(pack.format, 'atlas');
  assert.equal(pack.atlasFrames.length, 4);
  assert.deepEqual(pack.inferredGrid, { cols: 4, rows: 1 });
  assert.equal(pack.actions.length, 3);
  assert.equal(pack.actions[0].binding, 'idle');
  assert.equal(pack.actions[1].binding, 'jump');
  assert.equal(pack.actions[2].binding, 'skill');
  assert.equal(pack.actions[2].hotkey, 'j');
});
