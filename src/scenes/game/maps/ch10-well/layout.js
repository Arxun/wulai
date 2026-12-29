export const HALF = 32;
export const MAP_SIZE = 64;
export const BORDER_OUT = 16;
export const EDGE = HALF + BORDER_OUT;
export const SPAWN = [0, 4];
export const SPAWN_YAW = 0;
export const SPAWN_PITCH = 0.2;
export const SPAWN_DIST = 7.0;

export const OBSTACLES = { boxes: [] };

// walkSdf 返回负值为可走内部，正值为越界
export function walkSdf(x, z) {
  return Math.max(x - (22), (-22) - x, z - (23), (-20) - z);
}

export function rawWalkHeight() { return 0; }

export function buildMonstersForLayout() { return []; }
