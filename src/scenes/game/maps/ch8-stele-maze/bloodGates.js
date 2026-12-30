/**
 * 残碑迷宫「血纹碑门开墙机关」纯逻辑（不依赖 Three/React，可在 vitest 直接驱动）。
 *
 * 用户拍板：血纹碑门开墙机关 + 碑门解开后隐藏暗室剑冢获得终极魔剑「血狱·葬门」（攻 228）。
 * 规则：
 * - 选 3 座彼此远离的血纹碑门，立在真实迷宫巷道中，门宽按两侧墙距定制嵌墙封缝；
 * - 每座候选门都通过「从迷宫入口 SPAWN 出发的全图整数 BFS」严格验证：
 *   ① 关门时门外热点从 SPAWN 可达；
 *   ② 关门时暗室站位被物理封死（任何可达格距暗室站位都 ≥0.95m，全图绕路也进不去）；
 *   ③ 关门后原迷宫 441 格参考目标（near 半径 2.0m）可达性一个不丢（绝不破坏原迷宫全连通契约）。
 * - 开启消耗 1 枚「血纹潮核」（击杀碑巷鬼怪掉 1 枚、残碑血魔掉 3 枚）；开启后碑墙 1.5 秒沉入地下，动态碰撞同步撤除。
 * - 三座门：最远最偏一座为「葬门禁龛」（藏剑冢，触发专属剧情拔「血狱·葬门」），其余两座为秘库（各藏厚赏木宝箱）。
 *
 * 性能契约（2026-12-30 优化）：
 * - BLOOD_GATES 是迷宫静态几何的确定性纯函数，坐标离线预计算为字面量常量，模块加载 0ms；
 * - 严禁在模块顶层重跑 walkSdf 网格扫描 / 全图 BFS 枚举（原实现每次进任意地图随 chapter1 加载白烧约 1.03s@1x / 3.6s@4x CPU 主线程）；
 * - 迷宫布局（ch8-stele-maze/layout.js）若变更，执行 `node tools/maze/regen-blood-gates.mjs` 重新生成；
 *   执行 `node tools/maze/regen-blood-gates.mjs --check` 可校验字面量是否与当前迷宫布局严格一致。
 */

/* BLOOD_GATES_BAKED_START */
export const BLOOD_GATES = [
  {
    "id": "bloodGateZangmen",
    "index": 0,
    "kind": "zangmen",
    "chestId": null,
    "x": -19,
    "z": -51.5,
    "hw": 2.88,
    "hd": 0.17,
    "halfW": 2.88,
    "yaw": 0,
    "slabYaw": 0,
    "ux": 0,
    "uz": -1,
    "cx": -19,
    "cz": -51.5,
    "pocketX": -19.724999999999998,
    "pocketZ": -50.099999999999994,
    "contentX": -19.049999999999997,
    "contentZ": -49.65,
    "pocketStandX": -20.4,
    "pocketStandZ": -50.55,
    "hotspotX": -19,
    "hotspotZ": -52.85,
    "hotspotId": "mbGate:bloodGateZangmen"
  },
  {
    "id": "bloodGateVault1",
    "index": 1,
    "kind": "vault",
    "chestId": "hcMazeVault1",
    "x": 41.5,
    "z": -12,
    "hw": 2.6799999999999997,
    "hd": 0.17,
    "halfW": 2.6799999999999997,
    "yaw": 0,
    "slabYaw": 0,
    "ux": 0,
    "uz": -1,
    "cx": 41.5,
    "cz": -12,
    "pocketX": 41.925000000000004,
    "pocketZ": -10.949999999999996,
    "contentX": 42.60000000000001,
    "contentZ": -10.5,
    "pocketStandX": 41.25,
    "pocketStandZ": -11.399999999999991,
    "hotspotX": 41.5,
    "hotspotZ": -13.35,
    "hotspotId": "mbGate:bloodGateVault1"
  }
];
/* BLOOD_GATES_BAKED_END */

export const BLOOD_GATE_BY_ID = Object.fromEntries(BLOOD_GATES.map((g) => [g.id, g]));
export const BLOOD_GATE_SINK_DURATION = 1.5;

export function bloodGateFlag(gateId) {
  return `mbgOpen:${gateId}`;
}

let deps = { getPicked: null };
export function bindBloodGateDeps({ getPicked } = {}) {
  deps = { getPicked: typeof getPicked === 'function' ? getPicked : null };
}

function pickedOf(p) {
  return p || (deps.getPicked ? deps.getPicked() : null);
}

export function isBloodGateOpen(gateId, p = null) {
  const pp = pickedOf(p);
  return Boolean(pp && pp[bloodGateFlag(gateId)]);
}

export function getBloodCores(p = null) {
  const pp = pickedOf(p);
  const n = Number(pp?.mbgCores || 0);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

export function addBloodCores(n = 1) {
  const pp = pickedOf(null);
  if (!pp || !(n > 0)) return getBloodCores();
  const next = getBloodCores(pp) + Math.floor(n);
  pp.mbgCores = next;
  return next;
}

export function tryOpenBloodGate(gateId, p = null) {
  const pp = pickedOf(p);
  if (!pp) return { ok: false, reason: 'noState', coresLeft: 0 };
  if (isBloodGateOpen(gateId, pp)) return { ok: true, alreadyOpen: true, coresLeft: getBloodCores(pp) };
  const cur = getBloodCores(pp);
  if (cur < 1) return { ok: false, reason: 'needCore', coresLeft: cur };
  pp.mbgCores = cur - 1;
  pp[bloodGateFlag(gateId)] = true;
  return { ok: true, opened: true, coresLeft: pp.mbgCores };
}

let cachedMask = '';
let cachedClosedBoxes = [];
export function closedBloodGateBoxes() {
  const p = deps.getPicked ? deps.getPicked() : null;
  const mask = BLOOD_GATES.map((g) => (isBloodGateOpen(g.id, p) ? '1' : '0')).join('');
  if (mask !== cachedMask) {
    cachedMask = mask;
    cachedClosedBoxes = BLOOD_GATES.filter((g) => mask[g.index] === '0').map((g) => ({
      x: g.x, z: g.z, hw: g.hw, hd: g.hd, yaw: 0,
    }));
  }
  return cachedClosedBoxes;
}

export function canInteractZangmenTomb(p = null) {
  const pp = pickedOf(p);
  const zg = BLOOD_GATES.find((g) => g.kind === 'zangmen');
  if (!zg || !pp) return false;
  return isBloodGateOpen(zg.id, pp) && !pp.mazeZangmenTaken;
}
