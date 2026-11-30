import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateRulerStep,
  computeSliceRects,
  createEvenSplits,
  fitAspectCropCentered,
  mediaToScreenCoord,
  resizeCropRect,
  screenToMediaCoord,
  updateSplitAt,
} from './slicingMath';

test('createEvenSplits generates evenly spaced normalized splits', () => {
  assert.deepEqual(createEvenSplits(1), []);
  assert.deepEqual(createEvenSplits(2), [0.5]);
  const three = createEvenSplits(3);
  assert.equal(three.length, 2);
  assert.ok(Math.abs(three[0] - 1 / 3) < 1e-6);
  assert.ok(Math.abs(three[1] - 2 / 3) < 1e-6);
});

test('updateSplitAt enforces monotonic ordering between neighbor splits', () => {
  const initial = [0.33, 0.66];
  const pushedRight = updateSplitAt(initial, 0, 0.9);
  assert.ok(pushedRight[0] < pushedRight[1]);
  assert.ok(pushedRight[0] <= 0.64);

  const pushedLeft = updateSplitAt(initial, 1, 0.1);
  assert.ok(pushedLeft[1] > pushedLeft[0]);
  assert.ok(pushedLeft[1] >= 0.35);
});

test('computeSliceRects produces exact tile grid covering full media without gaps', () => {
  const cells = computeSliceRects({
    mediaW: 900,
    mediaH: 600,
    cropEnabled: false,
    cropRect: { x: 0, y: 0, width: 900, height: 600 },
    rowSplits: createEvenSplits(2),
    colSplits: createEvenSplits(3),
    guides: [],
  });

  assert.equal(cells.length, 6);
  assert.deepEqual(cells[0], { row: 1, col: 1, index: 1, x: 0, y: 0, width: 300, height: 300 });
  assert.deepEqual(cells[5], { row: 2, col: 3, index: 6, x: 600, y: 300, width: 300, height: 300 });

  const totalArea = cells.reduce((sum, cell) => sum + cell.width * cell.height, 0);
  assert.equal(totalArea, 900 * 600);
});

test('computeSliceRects combines PS guides with grid splits and respects crop bounds', () => {
  const cells = computeSliceRects({
    mediaW: 1000,
    mediaH: 800,
    cropEnabled: true,
    cropRect: { x: 100, y: 100, width: 600, height: 400 },
    rowSplits: [0.5], // y = 300
    colSplits: [0.5], // x = 400
    guides: [
      { id: 'g1', orientation: 'v', position: 250 }, // inside crop -> adds vertical cut
      { id: 'g2', orientation: 'v', position: 50 },  // outside crop -> ignored
      { id: 'g3', orientation: 'h', position: 300 }, // duplicate of rowSplit -> merged
    ],
  });

  // 2 rows (100..300, 300..500) x 3 cols (100..250, 250..400, 400..700) = 6 tiles
  assert.equal(cells.length, 6);
  assert.equal(cells[0].x, 100);
  assert.equal(cells[0].width, 150);
  assert.equal(cells[2].x, 400);
  assert.equal(cells[2].width, 300);
  const totalArea = cells.reduce((sum, cell) => sum + cell.width * cell.height, 0);
  assert.equal(totalArea, 600 * 400);
});

test('fitAspectCropCentered and resizeCropRect maintain aspect ratio within bounds', () => {
  const square = fitAspectCropCentered(1200, 800, 1);
  assert.deepEqual(square, { x: 200, y: 0, width: 800, height: 800 });

  const shrunk = resizeCropRect(square, 'se', -200, -100, 1200, 800, 1);
  assert.equal(shrunk.width, shrunk.height);
  assert.equal(shrunk.x, 200);
  assert.equal(shrunk.y, 0);
  assert.equal(shrunk.width, 600);
});

test('screen/media coordinate round-trip and ruler step selection', () => {
  const screen = mediaToScreenCoord(450, 120, 600, 1200);
  assert.equal(screen, 345);
  const media = screenToMediaCoord(screen, 120, 600, 1200);
  assert.equal(media, 450);

  const step = calculateRulerStep(0.5);
  assert.equal(step.major, 200);
  assert.equal(step.minor, 40);
});
