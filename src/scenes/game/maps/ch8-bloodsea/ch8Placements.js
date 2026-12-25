import { mulberry32 } from '../../../../lib/math/random';
import { walkSdf } from './layout';

/**
 * 纯 JS 摆放计算（不 import three，可直接单测）：
 * 输出 `<InstancedPack>` 标准 items 与铁索链节参数。
 * 外圈岩石、水中断柱、远水石笋严格放在可行走区之外（walkSdf > 安全间距），
 * 裂纹贴面石板半嵌在湿石台内部，绝不阻挡任何主路与环路。
 */

function item(model, x, y, z, yaw, sx, sy = sx, sz = sx, rx = 0, rz = 0, tint = 1) {
  return { model, x, y, z, yaw, scale: [sx, sy, sz], rx, rz, tint };
}

function catenaryPoint(a, b, sag, t) {
  return {
    x: a[0] + (b[0] - a[0]) * t,
    y: a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag,
    z: a[2] + (b[2] - a[2]) * t,
  };
}

export function buildCh8Pack(terrainHeight) {
  const items = [];
  const chainLinks = [];

  // 1) 外圈玄武岩柱林
  {
    const rnd = mulberry32(8201);
    const n = 58;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (rnd() - 0.5) * 0.06;
      const r = 1 + rnd() * 0.22;
      const x = Math.cos(a) * 84 * r;
      const z = 4 + Math.sin(a) * 82 * r;
      const s = 4.8 + rnd() * 3.6;
      items.push(item('c8BasaltColumn', x, -2.4, z, rnd() * Math.PI * 2, s, s * (0.9 + rnd() * 0.4), s, (rnd() - 0.5) * 0.08, (rnd() - 0.5) * 0.08));
    }
  }

  // 2) 内圈洞窟残岩壁环（X 宽边对准切线围城一圈）
  {
    const rnd = mulberry32(8202);
    const n = 44;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      let x = Math.cos(a) * (65 + rnd() * 3);
      let z = 4 + Math.sin(a) * (64 + rnd() * 3);
      const yaw = Math.atan2(-Math.cos(a), -Math.sin(a));
      const s = 3.2 + rnd() * 1.1;
      // 所有洞壁岩块统一按自身水平包络做 walkSdf 净空避让：沿径向外推到完全离开任何可走路面/平台 ≥2.5m，
      // 杜绝岩壁吞掉支线石门 B 或插入石阶台面的穿模（保留径向方向与切向 yaw 作为背后岩壁）。
      const footR = Math.hypot(2.0 * s, 1.095 * s);
      for (let guard = 0; guard < 30 && walkSdf(x, z) < footR + 2.5; guard++) {
        const dx = x, dz = z - 4;
        const len = Math.hypot(dx, dz) || 1;
        x += (dx / len) * 1.0;
        z += (dz / len) * 1.0;
      }
      items.push(item('c8CaveWall', x, -2.0, z, yaw, s, s * (1.05 + rnd() * 0.3), s * 1.5));
    }
  }

  // 3) 黑曜石尖岩簇（封面两侧黑尖石剪影）
  {
    const rnd = mulberry32(8203);
    const clusters = [
      [-24, -22], [-31, -14], [-21, -34], [25, -20], [32, -10], [23, -34],
      [-27, 18], [28, 20], [-18, -42], [18, -44],
    ];
    for (const [cx, cz] of clusters) {
      const cnt = 3 + Math.floor(rnd() * 3);
      for (let j = 0; j < cnt; j++) {
        const x = cx + (rnd() - 0.5) * 6;
        const z = cz + (rnd() - 0.5) * 6;
        if (walkSdf(x, z) < 4.5) continue;
        const s = 3.2 + rnd() * 3.6;
        items.push(item('c8ObsidianFang', x, -0.6, z, rnd() * Math.PI * 2, s * (0.8 + rnd() * 0.4), s * 1.25, s, (rnd() - 0.5) * 0.12, (rnd() - 0.5) * 0.12));
      }
    }
  }

  // 4) 远水石笋与细高岩峰
  {
    const rnd = mulberry32(8204);
    let placed = 0;
    let guard = 0;
    while (placed < 34 && guard++ < 500) {
      const x = (rnd() - 0.5) * 86;
      const z = -50 + rnd() * 100;
      if (walkSdf(x, z) < 5.0) continue;
      const s = 2.0 + rnd() * 2.8;
      items.push(item('c8Stalagmite', x, -0.9, z, rnd() * Math.PI * 2, s * (0.8 + rnd() * 0.35), s * (1.1 + rnd() * 0.6), s));
      placed++;
    }
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + 0.12;
      const x = Math.cos(a) * 56;
      const z = 4 + Math.sin(a) * 55;
      if (walkSdf(x, z) < 8.0) continue;
      const s = 4.2 + rnd() * 3;
      items.push(item('c8RockSpire', x, -1.5, z, rnd() * Math.PI * 2, s, s * (1.1 + rnd() * 0.4), s));
    }
  }

  // 5) 洞顶倒挂钟乳石（ch7 原模型尖朝下：底 y=0 是尖、顶 y=1.8*sy 接洞顶，不翻转）
  {
    const rnd = mulberry32(8205);
    for (let i = 0; i < 96; i++) {
      let x;
      let z;
      if (i < 36) {
        const side = i % 2 === 0 ? -1 : 1;
        x = side * (3.4 + rnd() * 3.5);
        z = -15 + (i / 36) * 23 + (rnd() - 0.5) * 1.2;
      } else {
        const a = rnd() * Math.PI * 2;
        const r = 12 + rnd() * 30;
        x = Math.cos(a) * r;
        z = 4 + Math.sin(a) * r;
      }
      const topY = 32.2;
      const sy = 2.6 + rnd() * 5.2;
      const sxz = 1.2 + rnd() * 1.8;
      items.push(item('c8Stalactite', x, topY - 1.8 * sy, z, rnd() * Math.PI * 2, sxz, sy, sxz));
    }
  }

  // 6) 石台外缘潮水里半埋的断方柱（严格在 walkSdf > 0.95 非行走区，玩家走不到、也不需空气墙）
  {
    const rnd = mulberry32(8206);
    const anchors = [
      [0, 32, 9.4], [0, 12.6, 7.4], [0, -1.5, 8.6], [13, -2, 4.5], [-13, -1.2, 4.5],
      [11.2, -11.2, 4.2], [-11.2, -10.6, 4.2], [0, -8.6, 8.2], [29, 2, 8.2], [-29, 2, 8.2], [0, 38, 12.5], [-46, -40, 7.0], [32, -26, 6.8], [-7, -28, 6.2], [9, -29, 6.2], [45, -40.8, 7.4], [41, -31, 5.2],
    ];
    for (const [cx, cz, baseR] of anchors) {
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2 + rnd() * 0.5;
        const r = baseR + rnd() * 3.2;
        const x = cx + Math.cos(a) * r;
        const z = cz + Math.sin(a) * r;
        if (walkSdf(x, z) < 0.95) continue;
        const s = 0.85 + rnd() * 0.65;
        items.push(item('c8BrokenColumn', x, -0.45, z, rnd() * Math.PI * 2, s * 0.9, s * (0.8 + rnd() * 0.4), s * 0.9, (rnd() - 0.5) * 0.14, (rnd() - 0.5) * 0.14));
      }
    }
  }

  // 7) 石台湿面上的暗红水脉裂纹石板（半嵌地面，仅装饰不加碰撞）
  {
    const rnd = mulberry32(8207);
    const zones = [
      [0, -1.5, 6.0, 4.5, 22],
      [0, 12.6, 5.0, 3.4, 10],
      [13.0, -2.0, 2.2, 2.6, 5],
      [-13.0, -1.2, 2.2, 2.5, 5],
      [11.2, -11.2, 1.8, 1.8, 4],
      [-11.2, -10.6, 1.8, 1.8, 4],
      [0, 32, 6.8, 4.6, 12], [29, 2, 5.5, 4.5, 10], [-29, 2, 5.5, 4.5, 10], [0, 38, 8.5, 4, 12], [-46, -40, 4.5, 4, 7], [32, -26, 4, 3.5, 6], [-7, -28, 3.5, 2.6, 6], [9, -29, 3.5, 2.6, 6], [45, -40.8, 4.0, 3.2, 6], [41, -31, 2.2, 2.0, 3],
    ];
    for (const [cx, cz, rx, rz, count] of zones) {
      let n = 0;
      let tries = 0;
      while (n < count && tries++ < 120) {
        const x = cx + (rnd() - 0.5) * 2 * rx;
        const z = cz + (rnd() - 0.5) * 2 * rz;
        if (walkSdf(x, z) > -1.3) continue;
        if (Math.hypot(x - -3.8, z - 11.15) < 1.4) continue;
        const y = terrainHeight(x, z) - 0.024;
        const s = 1.5 + rnd() * 1.6;
        items.push(item('c8CrackedSlab', x, y, z, rnd() * Math.PI, s, 1, s * (0.85 + rnd() * 0.3)));
        n++;
      }
    }
  }

  // 8) 崖壁铁镣环垂链（挂在内圈湿岩壁立面上）
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.2;
    const x = Math.cos(a) * 36.2;
    const z = 8 + Math.sin(a) * 38.2;
    const yaw = Math.atan2(-x, 8 - z);
    items.push(item('c8Manacle', x, 4.5 + (i % 3) * 1.4, z, yaw, 2.6, 2.6, 2.6));
  }

  // 9) 四条镇门悬索铁链（位于高空或台外潮水上空，不穿过玩家可走头顶低处）
  {
    const runs = [
      { a: [-38, 32, 52], b: [-14.5, 10.5, 44], sag: 3.2, scale: 1.7 },
      { a: [38, 32, 52], b: [14.5, 10.5, 44], sag: 3.2, scale: 1.7 },
      { a: [-29, 27, -24], b: [-16.5, 11.5, -26], sag: 4.2, scale: 1.6 },
      { a: [29, 27, -24], b: [17.5, 13.0, -25], sag: 4.0, scale: 1.6 },
    ];
    for (const run of runs) {
      const approxLen = Math.hypot(run.b[0] - run.a[0], run.b[1] - run.a[1], run.b[2] - run.a[2]) + run.sag * 0.6;
      const step = 0.66 * run.scale;
      const count = Math.max(4, Math.floor(approxLen / step));
      for (let i = 0; i < count; i++) {
        const p0 = catenaryPoint(run.a, run.b, run.sag, i / count);
        const p1 = catenaryPoint(run.a, run.b, run.sag, (i + 1) / count);
        chainLinks.push({
          x: (p0.x + p1.x) * 0.5,
          y: (p0.y + p1.y) * 0.5,
          z: (p0.z + p1.z) * 0.5,
          tx: p1.x - p0.x,
          ty: p1.y - p0.y,
          tz: p1.z - p0.z,
          roll: i % 2 ? Math.PI * 0.5 : 0,
          scale: run.scale,
        });
      }
    }
  }

  return { items, chainLinks };
}

/**
 * 支线迷宫入口 B（沉碑石门）的「偏僻但可辨认」引路装饰点位（纯数据，供 BloodseaScenery 渲染与测试核对）。
 * 所有残碑/灯柱都放在非行走水缘（walkSdf ≥ 0.45），不侵入可走平台与栈道，因此不需要额外碰撞体、不存在空气墙。
 * 返回：
 * - lanterns：石门两侧半浸在潮里的引路残碑灯柱位置（带冷青鬼火光）；
 * - waymarks：沿 mazeApproach 最后几个拐弯外侧水缘斜插的断碑路标位置。
 */
export function buildMazeEntranceMarkers(gatePos = { x: -48.5, z: -41.5 }, gateYaw = Math.PI * 0.25) {
  // 把理想位置沿「离可走域更远」的方向推到 walkSdf ≥ minW 的水缘（确定性纯函数）
  function pushOutOfWalk(px, pz, minW = 0.45) {
    let x = px, z = pz;
    for (let i = 0; i < 40 && walkSdf(x, z) < minW; i++) {
      const e = 0.4;
      const gx = walkSdf(x + e, z) - walkSdf(x - e, z);
      const gz = walkSdf(x, z + e) - walkSdf(x, z - e);
      const gl = Math.hypot(gx, gz) || 1;
      x += (gx / gl) * 0.35;
      z += (gz / gl) * 0.35;
    }
    return { x, z };
  }

  // 沿门两侧法向 + 略朝来路方向各放一座引路灯柱
  const px = Math.cos(gateYaw), pz = -Math.sin(gateYaw);
  const fx = Math.sin(gateYaw), fz = Math.cos(gateYaw); // 门面法向（偏向东南来路）
  const lanterns = [
    { ...pushOutOfWalk(gatePos.x - px * 4.2 + fx * 1.2, gatePos.z - pz * 4.2 + fz * 1.2, 0.45), tilt: 0.06 },
    { ...pushOutOfWalk(gatePos.x + px * 4.2 + fx * 1.2, gatePos.z + pz * 4.2 + fz * 1.2, 0.45), tilt: -0.05 },
  ];

  const bendPts = [
    [-33.0, -13.2], [-25.5, -23.0], [-35.8, -30.6], [-42.2, -36.4],
  ];
  const waymarks = bendPts.map(([bx, bz], i) => {
    const m = pushOutOfWalk(bx, bz, 0.55);
    return { x: m.x, z: m.z, yaw: i * 1.1 + 0.4, tilt: (i % 2 ? -1 : 1) * 0.14 };
  });

  return { lanterns, waymarks };
}
