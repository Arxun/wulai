export const HALF = 40;
export const MAP_SIZE = 80;
export const BORDER_OUT = 16;
export const EDGE = HALF + BORDER_OUT;
export const SPAWN = [0, 14];
export const SPAWN_YAW = 0;
export const SPAWN_PITCH = 0.2;
export const SPAWN_DIST = 7.0;

export const OBSTACLES = { boxes: [] };

// walkSdf 返回负值为可走内部，正值为越界
export function walkSdf(x, z) {
  return Math.max(x - (25), (-25) - x, z - (24), (-21) - z);
}

export function rawWalkHeight() { return 0; }

export function buildMonstersForLayout() { return []; }
