/**
 * 石门占地，跟 public/models/gates/stone-gate.glb 对齐。
 * 门洞能走过人；柱和础挡住两侧。出入口只从门洞过，不能绕到门后。
 */
export const GATE_MOUTH = 0.5;
export const GATE_LEAD = 2.3;
export const GATE_BACK = 0.52;
export const GATE_PILLAR_X = 1.1;
export const GATE_PILLAR_HW = 0.48;
export const GATE_PILLAR_HD = 0.5;

const PLAYER_R = 0.34;

/**
 * 石门附近的局部远近。门外、门侧为正，门洞里为负。
 * 不用远处山壁的距离，免得碰撞一次把人推飞。
 */
export function gateZoneOver(x, z, gate, outward, lead = GATE_LEAD) {
  const along = (z - gate.z) * outward;
  if (along <= -lead) return null;
  const side = Math.abs(x - gate.x) - GATE_MOUTH;
  const back = along - GATE_BACK;
  return Math.max(side, back);
}

/**
 * 出入口收到石门上。门洞里仍可走，两侧和门后算出界。
 */
export function closeGateOver(over, x, z, gate, outward, lead = GATE_LEAD) {
  const zone = gateZoneOver(x, z, gate, outward, lead);
  if (zone == null) return over;
  if (zone > 0) return zone;
  return Math.min(over, zone);
}

/** 门洞这一条缝。村界外那种空地够不到门口时，用它把路接到门前。 */
export function gateCorridorOver(x, z, gate, outward, reach) {
  const along = (z - gate.z) * outward;
  if (along > GATE_BACK || along < -reach) return Infinity;
  return Math.abs(x - gate.x) - GATE_MOUTH;
}

/**
 * 柱础挡住门洞两侧。人从门洞里擦到柱子，往门洞中间推；从外侧擦到，停在柱外。
 */
export function pushStoneGate(at, gate, radius = PLAYER_R) {
  let x = at.x;
  let z = at.z;
  let nx = at.nx;
  let nz = at.nz;
  let hit = at.hit;
  const inner = GATE_PILLAR_X - GATE_PILLAR_HW - radius;
  const outer = GATE_PILLAR_X + GATE_PILLAR_HW + radius;
  const hd = GATE_PILLAR_HD + radius;
  for (const side of [-1, 1]) {
    const cx = gate.x + side * GATE_PILLAR_X;
    if (Math.abs(z - gate.z) > hd) continue;
    const dx = x - cx;
    if (Math.abs(dx) >= GATE_PILLAR_HW + radius) continue;
    if (Math.abs(x - gate.x) < GATE_PILLAR_X) {
      x = gate.x + side * inner;
      nx = -side;
    } else {
      x = gate.x + side * outer;
      nx = side;
    }
    nz = 0;
    hit = true;
  }
  if (!hit) return at;
  return { x, z, nx, nz, hit: true };
}
