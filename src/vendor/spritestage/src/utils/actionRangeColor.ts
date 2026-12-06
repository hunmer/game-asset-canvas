import type { SpriteAction } from '../types/sprite';
import { getNormalizedRange } from './animationEngine';

export function getActionRangeColor(index: number, opacity = 1): string {
  const hue = (index * 137.508) % 300;
  // 蓝色留给正在编辑的动作。
  return `hsl(${hue < 175 ? hue : hue + 60} 78% 49% / ${opacity})`;
}

export function getOtherActionRanges(actions: SpriteAction[], editingId: string, totalFrames: number) {
  const frames: Array<Array<{ name: string; index: number }> | undefined> = new Array(totalFrames);
  actions.forEach((action, index) => {
    if (action.id === editingId) return;
    const { start, end } = getNormalizedRange(action, totalFrames);
    for (let frame = start; frame <= end; frame++) {
      (frames[frame] ??= []).push({ name: action.name, index });
    }
  });
  return frames;
}
