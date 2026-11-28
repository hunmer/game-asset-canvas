import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const playerSource = fs.readFileSync(new URL('./FrameSequencePlayer.jsx', import.meta.url), 'utf8');
const vendorLoaderSource = fs.readFileSync(new URL('../utils/image-ops/cdn.js', import.meta.url), 'utf8');

test('frame player renders directly without an iframe', () => {
  assert.doesNotMatch(playerSource, /<iframe\b/i);
});

test('frame player advances locally and releases its timer', () => {
  assert.match(playerSource, /setInterval\(\(\) =>/);
  assert.match(playerSource, /return \(\) => clearInterval\(timer\)/);
  assert.match(playerSource, /<img[\s\S]*src=\{currentUrl\}/);
  assert.doesNotMatch(playerSource, /getFastImageSequence/);
  assert.doesNotMatch(vendorLoaderSource, /getFastImageSequence/);
});

test('frame player exposes a loop toggle and stops at the end when loop is disabled', () => {
  assert.match(playerSource, /Repeat2/);
  assert.match(playerSource, /aria-pressed=\{loop\}/);
  assert.match(playerSource, /if \(!loop && current >= end\) \{[\s\S]*setPlaying\(false\);[\s\S]*return;/);
  assert.match(playerSource, /const next = current >= end \? start : current \+ 1/);
});

test('changing the playback range preserves player state and only clamps an out-of-range frame', () => {
  assert.match(playerSource, /const frameSourceKey = frames\.join\('\|'\)/);
  assert.match(playerSource, /\}, \[autoPlay, frameSourceKey\]\);/);
  assert.doesNotMatch(playerSource, /const sequenceKey = `\$\{start\}:\$\{end\}/);
  assert.match(playerSource, /const next = clamp\(currentFrameRef\.current, start, end\)/);
  assert.match(playerSource, /if \(next === currentFrameRef\.current\) return;/);
});
