import { STORY_FX } from './storyFxCatalog';

/**
 * 剧情特效的登记表。
 *
 * 一句台词说 fx，就在这里排一个实例；StoryFx 照着演，演完自己销号。
 * 位置是世界坐标，所以换图时整表清空 —— 换了图这些点就不在原地了。
 */

const instances = new Map();
const listeners = new Set();
let seq = 0;

export function playStoryFx(id, opts = {}) {
  const spec = STORY_FX[id];
  if (!spec) return null;
  const key = `${id}#${++seq}`;
  const inst = {
    key,
    id,
    x: opts.x ?? 0,
    y: opts.y ?? 0,
    z: opts.z ?? 0,
    duration: opts.duration ?? spec.duration,
    hold: spec.hold === true,
    fromX: opts.fromX,
    fromY: opts.fromY,
    fromZ: opts.fromZ,
  };
  instances.set(key, inst);
  emit();
  return inst;
}

export function endStoryFx(key) {
  if (instances.delete(key)) emit();
}

export function storyFxList() {
  return [...instances.values()];
}

export function clearStoryFx() {
  if (!instances.size) return;
  instances.clear();
  emit();
}

export function subscribeStoryFx(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function emit() {
  for (const fn of listeners) fn();
}
