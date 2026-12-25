/** 与 kit/ch6Detail.js buildMoonWall 碰撞公式完全一致的月洞两侧墙垛 OBB（纯函数）。 */
export function moonSideOBBs(moon) {
  const W = moon.width ?? 6.8;
  const R = moon.radius ?? 1.95;
  const D = 0.56;
  const yaw = moon.yaw ?? 0;
  const cyHole = R * 0.55;
  const halfAtGround = Math.sqrt(Math.max(0.2, R * R - cyHole * cyHole));
  const sideW = Math.max(0.1, W / 2 - halfAtGround);
  const ox = moon.x, oz = moon.z;
  const out = [];
  for (const sign of [-1, 1]) {
    const lx = sign * (halfAtGround + sideW / 2);
    out.push({
      x: ox + Math.cos(yaw) * lx,
      z: oz - Math.sin(yaw) * lx,
      yaw,
      hw: sideW / 2 + 0.04,
      hd: D / 2 + 0.03,
      tag: 'moonWall',
    });
  }
  return out;
}
