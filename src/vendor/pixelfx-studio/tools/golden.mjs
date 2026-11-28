#!/usr/bin/env node
// Pixel-exact golden regression tool for pixelfx effects.
//
//   node tools/golden.mjs --record              record all effects to records/golden.json
//   node tools/golden.mjs --record fire         record/update only fire/*
//   node tools/golden.mjs --verify              verify all recorded effects (0 pixel diff)
//   node tools/golden.mjs --verify fire         verify only fire/*

import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, allIds, resolveIds, loadEffect, renderFrames, save } from "./lib/fxlib.mjs";

const GOLDEN_PATH = join(ROOT, "records", "golden.json");
const args = process.argv.slice(2);
const flags = new Set();
const pats = [];
for (const a of args) {
  if (a.startsWith("--")) flags.add(a.slice(2));
  else pats.push(a);
}

const mode = flags.has("record") ? "record" : flags.has("verify") ? "verify" : null;
if (!mode) {
  console.error("usage: node tools/golden.mjs --record|--verify [pattern...] [--if-exists]");
  process.exit(1);
}

function hashEffect(fx) {
  const r = renderFrames(fx);
  const frameHashes = r.frames.map((f) => {
    const h = createHash("sha256");
    h.update(Buffer.from(f.raw.buffer, f.raw.byteOffset, f.raw.byteLength));
    h.update(Buffer.from(f.light.buffer, f.light.byteOffset, f.light.byteLength));
    return h.digest("hex").slice(0, 16);
  });
  return { w: r.w, h: r.h, fps: r.fps, n: r.n, frames: frameHashes };
}

const ids = pats.length ? resolveIds(pats) : allIds();
if (!ids.length) process.exit(1);

if (mode === "record") {
  const existing = existsSync(GOLDEN_PATH) ? JSON.parse(readFileSync(GOLDEN_PATH, "utf8")) : { version: 1, effects: {} };
  const t0 = performance.now();
  for (const id of ids) {
    const fx = await loadEffect(id);
    existing.effects[id] = hashEffect(fx);
  }
  existing.recordedAt = new Date().toISOString();
  save(GOLDEN_PATH, JSON.stringify(existing, null, 2));
  console.log(`golden: recorded ${ids.length} effects -> ${GOLDEN_PATH} (${((performance.now() - t0) / 1000).toFixed(1)}s)`);
} else {
  if (!existsSync(GOLDEN_PATH)) {
    if (flags.has("if-exists")) {
      console.log("golden: no records/golden.json yet, skipping verification");
      process.exit(0);
    }
    console.error(`golden: ${GOLDEN_PATH} not found. Run: node tools/golden.mjs --record`);
    process.exit(1);
  }
  const data = JSON.parse(readFileSync(GOLDEN_PATH, "utf8"));
  const t0 = performance.now();
  let passed = 0, failed = 0, missing = 0;
  for (const id of ids) {
    const expected = data.effects?.[id];
    if (!expected) {
      missing++;
      continue;
    }
    const fx = await loadEffect(id);
    const actual = hashEffect(fx);
    const diffs = [];
    if (actual.w !== expected.w || actual.h !== expected.h) diffs.push(`size ${expected.w}x${expected.h} -> ${actual.w}x${actual.h}`);
    if (actual.n !== expected.n) diffs.push(`frames ${expected.n} -> ${actual.n}`);
    else {
      const bad = [];
      for (let i = 0; i < actual.n; i++) if (actual.frames[i] !== expected.frames[i]) bad.push(i);
      if (bad.length) diffs.push(`${bad.length}/${actual.n} frames differ (first: #${bad[0]})`);
    }
    if (diffs.length) {
      failed++;
      console.log(`FAIL  ${id}: ${diffs.join("; ")}`);
    } else {
      passed++;
    }
  }
  console.log(`\ngolden: ${passed} pass, ${failed} fail${missing ? `, ${missing} unrecorded` : ""} (${((performance.now() - t0) / 1000).toFixed(1)}s)`);
  process.exit(failed ? 1 : 0);
}
