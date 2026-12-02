import { FOOT } from '../kit/furniture';

/** 堂屋要摆的家具。热汤、柜台、灶台缝的位置别挪。 */
export const ROOM = [
  { kind: 'counter', x: 0, z: 1.35 },
  { kind: 'squareTable', x: 3.35, z: 3.15 },
  { kind: 'stool', x: 3.35, z: 4.02 },
  { kind: 'stool', x: 2.42, z: 3.15 },
  { kind: 'squareTable', x: -2.35, z: 3.55 },
  { kind: 'stool', x: -2.35, z: 4.38 },
  { kind: 'bench', x: -5.38, z: 1.55, yaw: Math.PI / 2 },
  { kind: 'cabinet', x: -5.5, z: -1.15, yaw: Math.PI / 2 },
  { kind: 'door', x: -0.2, z: -4.68 },
  { kind: 'window', x: -5.72, z: 0.2, yaw: Math.PI / 2 },
  { kind: 'window', x: 5.72, z: -0.55, yaw: -Math.PI / 2 },
  { kind: 'rug', x: 3.35, z: 3.15 },
  { kind: 'painting', x: 2.5, z: -4.66 },
  { kind: 'candle', x: -0.85, z: 1.32, y: 0.92 },
  { kind: 'plank', x: 0.42, z: 1.28, y: 0.92, yaw: 0.25 },
  { kind: 'shavings', x: 0.1, z: 1.48, y: 0.93 },
  { kind: 'firewood', x: -4.45, z: -3.85 },
  { kind: 'stove', x: 4.15, z: -2.4 },
  { kind: 'bowl', x: 3.35, z: 3.02, y: 0.78 },
  { kind: 'vat', x: -3.5, z: 7.15 },
  { kind: 'broom', x: 3.3, z: 6.85, yaw: 0.4 },
];

const BLOCKS = new Set(['counter', 'squareTable', 'stool', 'bench', 'cabinet', 'door', 'firewood', 'stove', 'vat']);

export function roomBlockers() {
  const out = [];
  for (let i = 0; i < ROOM.length; i++) {
    const it = ROOM[i];
    if (!BLOCKS.has(it.kind)) continue;
    const foot = FOOT[it.kind];
    const swap = Math.abs(Math.sin(it.yaw || 0)) > 0.5;
    out.push({
      x: it.x,
      z: it.z,
      hw: swap ? foot.hd : foot.hw,
      hd: swap ? foot.hw : foot.hd,
    });
  }
  return out;
}
