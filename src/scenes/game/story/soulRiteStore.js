/**
 * 第七程「晚姝引魂 · 半魂归位」3D 实时演出时钟与轨迹参数（纯 JS，不依赖 three / DOM，Node 可直接测）。
 * 设计原则：
 * - 逻辑结算（CH07_soul_restored、收固魂丹、接韩戍 Boss 战）全部由 playLines 对话回调同步驱动，绝不靠 useFrame 回调推进逻辑；
 * - 本模块只给 3D 演出提供「第几次演出 + 开始时刻」与魂团飞行轨迹，视觉组件自行按 dt 推进并渲染，不参与战斗状态。
 */

export const soulRite = {
  seq: 0,        // 每启动一次演出递增；组件靠 seq 变化重置本地动画时钟
  active: false, // 是否处于一次引魂演出中（结束后保持 true 也无妨，由组件演完时间轴后转入常燃终态）
  source: '',    // 'wick' 灯芯支线提前引魂 | 'preboss' 韩戍战前主线保底引魂
  timeOverride: null, // 默认 null：实时 dt 推进；仅在调试/截图时手动指定演出秒数
};

export function beginSoulRite(source = 'preboss') {
  soulRite.seq += 1;
  soulRite.active = true;
  soulRite.source = source;
  return soulRite.seq;
}

export function clearSoulRite() {
  soulRite.seq = 0;
  soulRite.active = false;
  soulRite.source = '';
  soulRite.timeOverride = null;
}

/**
 * 引魂舞台站位与机位（纯函数、不 import 任何章节模块，杜绝循环依赖）：
 * 输入石灯热点坐标与晚姝当前立绘坐标，输出：
 * - 石灯本体位置：放在热点朝晚姝方向一侧，距晚姝约 0.8~1.3m（晚姝手能扶到灯），且紧贴热点 reach 内；
 * - 小武站位：站在石灯背晚姝一侧外约 2.35m，与晚姝隔灯对望（约 3.2m 对话距离）；
 * - 小武身体朝向 bodyYaw：面向石灯与晚姝（绝不背对晚姝）；
 * - 相机 camYaw：取小武面朝方向旋转 -65° 的侧前方机位，数学上保证：
 *   1) 镜头与小武视线夹角约 65°（<90°，看到小武 3/4 侧脸与表情，不是后脑勺，也不是背对晚姝）；
 *   2) 晚姝与石灯稳定落在屏幕左侧（小武面朝画面左边望着她们），三人互不遮挡。
 */
export function computeSoulRiteStage(hotspot, wanshuPos) {
  const hx = hotspot.x, hz = hotspot.z;
  let dx = wanshuPos.x - hx, dz = wanshuPos.z - hz;
  let hd = Math.hypot(dx, dz);
  if (hd < 1e-4) { dx = 1; dz = 0; hd = 1; }
  const ux0 = dx / hd, uz0 = dz / hd;

  // 石灯：放在晚姝手边约 1.12m 处（立绘与灯座不重叠、晚姝伸手扶得到灯），同时离热点 ≤1.15m 紧贴交互点
  const lampStep = Math.min(1.15, Math.max(0.25, hd - 1.12));
  const lampX = hx + ux0 * lampStep;
  const lampZ = hz + uz0 * lampStep;

  // 小武：站在「晚姝 -> 石灯」延长线上、石灯外侧 1.55m（晚姝—石灯—小武三点一线，晚姝与小武约 2.65m 对望）
  let lx = lampX - wanshuPos.x, lz = lampZ - wanshuPos.z;
  const ld = Math.hypot(lx, lz) || 1;
  lx /= ld; lz /= ld;
  const playerX = lampX + lx * 1.55;
  const playerZ = lampZ + lz * 1.55;

  // 小武注视点：晚姝与石灯之间（看灯也看人）
  const fx = lampX * 0.55 + wanshuPos.x * 0.45;
  const fz = lampZ * 0.55 + wanshuPos.z * 0.45;
  let vx = fx - playerX, vz = fz - playerZ;
  const vd = Math.hypot(vx, vz) || 1;
  vx /= vd; vz /= vd;

  const bodyYaw = Math.atan2(vx, vz);

  // toCam = u 旋转 -72°：镜头位于小武侧前方 72°（toCam·u = cos72° ≈ 0.31 > 0，看得到侧脸表情），
  // 且晚姝/石灯落在小武屏幕左侧约 -2.5m / -1.4m（camDist=7.8m 下稳在画面中左安全区，不贴边不出画）
  const cosT = 0.3090169944, sinT = -0.9510565163;
  const tcx = vx * cosT - vz * sinT;
  const tcz = vx * sinT + vz * cosT;
  const camYaw = Math.atan2(tcx, tcz);

  return { lampX, lampZ, playerX, playerZ, bodyYaw, camYaw, camPitch: 0.17, camDist: 7.8 };
}

/** 演出时间轴关键节点（秒，总长 8.4s）：装芯点灯 0~1.6，魂自雾滩来 1.6~3.5，绕灯盘旋 3.5~4.7，渡归心口 4.7~6.3，暖纹散开 6.3~8.4。 */
export const SOUL_RITE_TIMING = Object.freeze({
  igniteStart: 0,
  igniteFull: 1.6,
  flyLampStart: 1.6,
  reachLamp: 3.5,
  orbitEnd: 4.7,
  reachChest: 6.3,
  settleEnd: 8.4,
});

const smooth = (t) => {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
};

/**
 * 魂团在演出第 t 秒的三维坐标 [x, y, z]（out 可传入复用数组，零分配）。
 * - from：雾滩来向起点（门隙外上方）；
 * - lamp：引魂石灯火苗中心；
 * - chest：小武心口（实时位置，传入当前胸口坐标即自动追踪）；
 * 分段严格连续：起点无缝接绕灯、绕灯终点无缝接心口终点。
 */
function orbitPos(u, lamp, out) {
  const ang = -Math.PI / 2 + u * Math.PI * 2; // 从火苗正后方 (-Z) 起盘，整圈回到正后方
  const r = 0.6 - 0.26 * smooth(u);           // 半径从 0.60m 收到 0.34m，贴着石灯不飞散
  out[0] = lamp[0] + Math.cos(ang) * r;
  out[1] = lamp[1] + 0.16 + Math.sin(u * Math.PI * 2) * 0.07;
  out[2] = lamp[2] + Math.sin(ang) * r;
  return out;
}

export function soulFlightPoint(t, from, lamp, chest, out = [0, 0, 0]) {
  const T = SOUL_RITE_TIMING;
  const tt = Math.max(0, Math.min(T.settleEnd, t));
  if (tt < T.reachLamp) {
    // 1.6~3.5s：从门隙雾滩沿柔和弧线飞来，终点精确等于盘旋入口 orbitPos(0)
    const u = smooth((tt - T.flyLampStart) / (T.reachLamp - T.flyLampStart));
    const entry = orbitPos(0, lamp, [0, 0, 0]);
    const arc = Math.sin(u * Math.PI) * 0.9;
    out[0] = from[0] + (entry[0] - from[0]) * u;
    out[1] = from[1] + (entry[1] - from[1]) * u + arc;
    out[2] = from[2] + (entry[2] - from[2]) * u;
    return out;
  }
  if (tt < T.orbitEnd) {
    // 3.5~4.7s：绕火苗中心盘旋一整圈认路
    const u = (tt - T.reachLamp) / (T.orbitEnd - T.reachLamp);
    return orbitPos(u, lamp, out);
  }
  // 4.7~6.3s：从盘旋终点 orbitPos(1) 起笔，精确落入小武实时心口 chest
  const u = smooth((tt - T.orbitEnd) / (T.reachChest - T.orbitEnd));
  const start = orbitPos(1, lamp, [0, 0, 0]);
  const arcY = Math.sin(u * Math.PI) * 0.28;
  out[0] = start[0] + (chest[0] - start[0]) * u;
  out[1] = start[1] + (chest[1] - start[1]) * u + arcY;
  out[2] = start[2] + (chest[2] - start[2]) * u;
  return out;
}
