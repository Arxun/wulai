import * as THREE from 'three';
import { ZERO_POSE } from '../../../lib/animation/gait';
import { cameraObstacles, mapHalf, resolvePlayerObstacles, terrainHeight, vehicleSpawn } from '../maps/ground';
import { pushCircleOBBs } from '../maps/push';
import { getMapId } from '../maps/registry';
import { fitCarToGround } from './carGround';
import { hasSu7 } from '../story/ride';
import { combat } from '../stores/combatStore';
import { SU7_DRIVER_LOCAL } from './su7/driverSeat';
import { DEFAULT_VEHICLE_ID, VEHICLE_DEFS } from './registry';

const space = VEHICLE_DEFS[DEFAULT_VEHICLE_ID].space;

export const CAR_SIT_POSE = {
  ...ZERO_POSE,
  bodyY: 0,
  lean: 0.12,
  twist: 0,
  roll: 0,
  headPitch: -0.05,
  headYaw: 0.04,
  arms: [
    { shoulder: 0.38, elbow: 0.58, yaw: -0.06, roll: 0.04 },
    { shoulder: 0.34, elbow: 0.52, yaw: 0.1, roll: -0.03 },
  ],
};

export const SU7_SEAT = {
  x: SU7_DRIVER_LOCAL.x,
  y: SU7_DRIVER_LOCAL.y,
  z: SU7_DRIVER_LOCAL.z,
  yaw: SU7_DRIVER_LOCAL.rotY,
};

export const CAR_INTERACT_DIST = VEHICLE_DEFS[DEFAULT_VEHICLE_ID].interactDist;
export const START_IN_SU7 = VEHICLE_DEFS[DEFAULT_VEHICLE_ID].startInVehicle;

export const vehicle = {
  near: false,
  inCar: false,
  vehicleId: DEFAULT_VEHICLE_ID,
  poseRef: null,
  carX: 0,
  carZ: 0,
  carYaw: space.rotationY,
  /** 贴地后的俯仰、侧倾、车根高度。NaN 表示还没算过，下一帧直接贴上 */
  carPitch: NaN,
  carRoll: NaN,
  carGroundY: NaN,
  sink: space.sink,
  scale: space.scale,
  driveSpeed: 0,
  /** Su7Car 挂上场景后为 true；占位模型不算加载完 */
  ready: false,
  /** Su7Car：`bindSu7WheelModel` 后的 Wheel 组（replica wheelModel） */
  wheelHub: null,
  /** 当前可见、会转的 hub.children（调试 __pl.wheelN） */
  wheelSpinners: [],
};

const _tmp = new THREE.Vector3();

export function activeVehicleSpeedMult() {
  return VEHICLE_DEFS[vehicle.vehicleId]?.speedMult ?? 1;
}

export function syncCarFromPlayer(playerState) {
  if (!vehicle.inCar) return;
  vehicle.carX = playerState.pos.x;
  vehicle.carZ = playerState.pos.z;
  vehicle.carYaw = playerState.yaw;
  vehicle.driveSpeed = Math.hypot(playerState.vel.x, playerState.vel.z);
}

let _su7PlacementMounted = false;
export function setSu7PlacementMounted(v) { _su7PlacementMounted = Boolean(v); }
/** 场景里当前是否真实挂载了 SU7 停车模型（不含车内态，车内另有分支直接算） */
export function isSu7PlacementMounted() { return _su7PlacementMounted; }

/** 每帧把车姿收到坡面上。停着的车贴稳之后就不再重算 */
export function applyCarGroundFit(dt) {
  if (!vehicle.inCar && vehicle.fitStable
    && vehicle.fitX === vehicle.carX && vehicle.fitZ === vehicle.carZ && vehicle.fitYaw === vehicle.carYaw) {
    return;
  }
  const scale = vehicle.scale || 1;
  const sink = vehicle.sink || 0;
  const slope = measureThenFit(vehicle.carX, vehicle.carZ, vehicle.carYaw, scale, sink, dt);
  vehicle.carPitch = slope.pitch;
  vehicle.carRoll = slope.roll;
  vehicle.carGroundY = slope.y;
  vehicle.fitX = vehicle.carX;
  vehicle.fitZ = vehicle.carZ;
  vehicle.fitYaw = vehicle.carYaw;
  vehicle.fitStable = !vehicle.inCar
    && Math.abs(slope.pitch - slope.targetPitch) < 0.004
    && Math.abs(slope.roll - slope.targetRoll) < 0.004;
}

function measureThenFit(x, z, yaw, scale, sink, dt) {
  const target = fitCarToGround(x, z, yaw, scale, sink);
  if (!Number.isFinite(vehicle.carPitch) || !Number.isFinite(dt)) {
    return { ...target, targetPitch: target.pitch, targetRoll: target.roll };
  }
  const rise = 1 - Math.exp(-18 * dt);
  const settle = 1 - Math.exp(-10 * dt);
  let pitch = vehicle.carPitch + (target.pitch - vehicle.carPitch) * rise;
  let roll = vehicle.carRoll + (target.roll - vehicle.carRoll) * settle;
  let y = target.y;
  if (Math.abs(pitch - target.pitch) > 0.012 || Math.abs(roll - target.roll) > 0.012) {
    y = fitCarToGround(x, z, yaw, scale, sink, { pitch, roll }).y;
  } else {
    pitch = target.pitch;
    roll = target.roll;
  }
  if (Number.isFinite(vehicle.carGroundY) && y < vehicle.carGroundY) {
    y = vehicle.carGroundY + (y - vehicle.carGroundY) * settle;
  }
  return { pitch, roll, y, targetPitch: target.pitch, targetRoll: target.roll };
}

export function carLocalToWorld(lx, ly, lz, out = _tmp) {
  const { carX: x, carZ: z, carYaw: rotationY, sink, scale = 1 } = vehicle;
  const baseY = terrainHeight(x, z) - sink;
  const sx = lx * scale;
  const sy = ly * scale;
  const sz = lz * scale;
  const cos = Math.cos(rotationY);
  const sin = Math.sin(rotationY);
  out.set(x + sx * cos + sz * sin, baseY + sy, z - sx * sin + sz * cos);
  return out;
}

export function carWorldYaw() {
  return vehicle.carYaw + (SU7_SEAT.yaw || 0);
}

export function distToCarCenter(px, pz) {
  return Math.hypot(px - vehicle.carX, pz - vehicle.carZ);
}

// 允许停车/召唤/驾驶的开阔户外道路图（半山居屋内、血海剧情图、来城后期、古井、迷宫等特殊剧情场景不开放，保留剧情边界）
const SU7_ALLOWED_MAP_SET = new Set([
  'huangshan', 'ch8-steps',
  'yudao', 'yudao-east', 'yudao-west',
  'songjie', 'bujian-edge',
  'ch4-luanshi', 'ch4-tingfeng', 'ch4-qingshan',
  'ch5-nightroad', 'ch6-cloudroad',
]);

export function isSu7AllowedMap(id = getMapId()) {
  return SU7_ALLOWED_MAP_SET.has(id);
}

/** 直接把车摆到指定位置并重置贴地缓存（剧情发奖原地交车、未领支线时的落点摆放用） */
export function placeSu7At(x, z, yaw) {
  vehicle.carX = x;
  vehicle.carZ = z;
  vehicle.carYaw = yaw;
  vehicle.carPitch = NaN;
  vehicle.carRoll = NaN;
  vehicle.carGroundY = NaN;
  vehicle.driveSpeed = 0;
  vehicle.fitStable = false;
  vehicle.fitX = NaN;
  vehicle.fitZ = NaN;
  vehicle.fitYaw = NaN;
}

export function updateCarProximity(px, pz) {
  if (!isSu7AllowedMap()) {
    vehicle.near = false; // 非可停车地图上永不亮「按 F 上车」，杜绝跨图坐标残留引发幽灵车
    return;
  }
  vehicle.near = distToCarCenter(px, pz) <= CAR_INTERACT_DIST;
}

/**
 * 车停在哪由当前图给（黄山步道的出生台边）。
 * 换图时把车挪到新图的停车位；人已经在车上就不动。
 */
export function parkVehicleOnMap() {
  const spot = vehicleSpawn();
  if (!spot || vehicle.inCar) return false;
  vehicle.carX = spot.x;
  vehicle.carZ = spot.z;
  vehicle.carYaw = spot.rotationY ?? vehicle.carYaw;
  vehicle.carPitch = NaN;
  vehicle.carRoll = NaN;
  vehicle.carGroundY = NaN;
  vehicle.fitStable = false;
  return true;
}

/** 玩家活动范围：当前图半径再往里收 5 米 */
function playLimit() {
  return mapHalf() - 5;
}

/**
 * 把车放到玩家身侧（优先主驾那一侧），人站在车外、又在上车距离内。
 * 贴边时换另一侧或车头车尾，避免车心出空气墙。
 */
export function summonVehicleBeside(px, pz, yaw) {
  if (!vehicle.ready || vehicle.inCar) return false;
  const halfW = (space.halfWidth ?? 1.12) * (space.scale || 1);
  const halfL = (space.halfLength ?? 2.45) * (space.scale || 1);
  const side = halfW + 0.75;
  const fore = halfL + 0.85;
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const rx = Math.cos(yaw);
  const rz = -Math.sin(yaw);
  const spots = [
    [px + rx * side, pz + rz * side],
    [px - rx * side, pz - rz * side],
    [px - fx * fore, pz - fz * fore],
    [px + fx * fore, pz + fz * fore],
  ];
  const limit = playLimit();
  let pick = null;
  for (const [x, z] of spots) {
    if (Math.abs(x) > limit || Math.abs(z) > limit) continue;
    if (getMapId() === 'ch8-steps') {
      // 血海退路窄桥上：只把车召在湿石路面内（不悬空到潮水上方）
      const chk = resolvePlayerObstacles(x, z);
      if (Math.hypot(chk.x - x, chk.z - z) > 0.45) continue;
    }
    pick = [x, z];
    break;
  }
  if (!pick && getMapId() === 'ch8-steps') {
    // 玩家脚下即安全路点（窄路上后退半个车长也贴路）
    const bx = Math.max(-limit, Math.min(limit, px - fx * 2.2));
    const bz = Math.max(-limit, Math.min(limit, pz - fz * 2.2));
    const chk = resolvePlayerObstacles(bx, bz);
    pick = [chk.x, chk.z];
  }
  if (!pick) {
    pick = [
      Math.max(-limit, Math.min(limit, spots[0][0])),
      Math.max(-limit, Math.min(limit, spots[0][1])),
    ];
  }
  vehicle.carX = pick[0];
  vehicle.carZ = pick[1];
  vehicle.carYaw = yaw;
  vehicle.driveSpeed = 0;
  vehicle.fitStable = false;
  updateCarProximity(px, pz);
  return true;
}

/** 按键和移动端按钮共用：没加载完给提示，已经在车上则不动 */
export function summonVehicleForPlayer(px, pz, yaw) {
  if (combat.dead || vehicle.inCar) return false;
  if (!hasSu7()) {
    combat.toast = '还没有这辆车';
    combat.toastAge = 1.4;
    return false;
  }
  if (!isSu7AllowedMap()) {
    combat.toast = '这地方停不了车';
    combat.toastAge = 1.4;
    return false;
  }
  if (!vehicle.ready) {
    combat.toast = '载具加载中';
    combat.toastAge = 1.4;
    return false;
  }
  if (!summonVehicleBeside(px, pz, yaw)) return false;
  combat.toast = 'SU7 已到身边';
  combat.toastAge = 2.4;
  return true;
}

/**
 * 系统菜单「召唤车辆」专用（与旧 V 键函数解耦，保留旧函数 ready 守卫契约）：
 * - 不依赖 vehicle.ready：车模挂载中会由 Su7Car 挂载后读取最新 carX/Z/Yaw 落位；
 * - 在玩家周围多方向挑不卡建筑墙（OBB）、不卡树石崖边障碍、坡度平缓且留出不压玩家的空地；
 * - 摆好后立即贴地计算 + 刷新 near（车心距玩家 ≤5m），关闭菜单即可直接点「上车」或按 F。
 */
export function summonVehicleToPlayer(px, pz, yaw) {
  if (combat.dead || vehicle.inCar) return false;
  if (!hasSu7()) {
    combat.toast = '还没有这辆车';
    combat.toastAge = 2.0;
    return false;
  }
  if (!isSu7AllowedMap()) {
    combat.toast = '此处街巷或室内狭窄，去户外山路再召唤车辆';
    combat.toastAge = 2.6;
    return false;
  }
  const halfW = (space.halfWidth ?? 1.12) * (space.scale || 1);
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const rx = Math.cos(yaw);
  const rz = -Math.sin(yaw);
  const limit = playLimit();
  // 相对玩家的候选方向：正前方 4.4m 优先（抬头就能看到），再右前/左前/两侧/后侧兜底
  const offsets = [
    [fx * 4.4, fz * 4.4],
    [(fx + rx) * 3.0, (fz + rz) * 3.0],
    [(fx - rx) * 3.0, (fz - rz) * 3.0],
    [rx * 3.6, rz * 3.6],
    [-rx * 3.6, -rz * 3.6],
    [-fx * 3.6, -fz * 3.6],
    [fx * 6.0, fz * 6.0],
  ];
  const boxes = cameraObstacles() || [];
  let chosen = null;
  for (const [ox, oz] of offsets) {
    const x = Math.max(-limit, Math.min(limit, px + ox));
    const z = Math.max(-limit, Math.min(limit, pz + oz));
    if (Math.hypot(x - px, z - pz) < 2.8) continue; // 车心不能离人太近
    let ok = true;
    for (const lz of [-1.5, 0, 1.5]) {
      const sx = x + lz * fx;
      const sz = z + lz * fz;
      try {
        const wr = resolvePlayerObstacles(sx, sz, { ignoreSu7: true });
        if (wr && (wr.hit || Math.hypot(wr.x - sx, wr.z - sz) > 0.42)) { ok = false; break; }
      } catch (_) { /* 某图 resolvePlayerObstacles 不支持 opts 时忽略 */ }
      if (!ok) break;
      if (boxes.length) {
        const cr = pushCircleOBBs(sx, sz, halfW + 0.05, boxes);
        if (cr && cr.hit) { ok = false; break; }
      }
    }
    if (ok) { chosen = [x, z]; break; }
  }
  if (!chosen) {
    const bx = Math.max(-limit, Math.min(limit, px + fx * 4.4));
    const bz = Math.max(-limit, Math.min(limit, pz + fz * 4.4));
    try {
      const wr = resolvePlayerObstacles(bx, bz, { ignoreSu7: true });
      chosen = wr ? [wr.x, wr.z] : [bx, bz];
    } catch (_) {
      chosen = [bx, bz];
    }
  }
  placeSu7At(chosen[0], chosen[1], yaw);
  try { applyCarGroundFit(0); } catch (_) { /* Su7Car 下一帧也会重算贴地 */ }
  updateCarProximity(px, pz);
  combat.toast = 'SU7 已召唤到身边，点「上车」或按 F 即可驾驶';
  combat.toastAge = 2.6;
  return true;
}

export function toggleSu7Entry(px, pz, playerState) {
  updateCarProximity(px, pz);
  if (vehicle.inCar) {
    exitSu7(playerState);
    return true;
  }
  // 未拥有 SU7 或在禁停地图上时，即使 near=true 也不能上幽灵车（车内按 F 下车不受限，在上面已放行）。
  if (!hasSu7() || !vehicle.near || !isSu7AllowedMap()) return false;
  enterSu7(playerState);
  return true;
}

export function enterSu7(playerState) {
  vehicle.inCar = true;
  playerState.vel.set(0, 0, 0);
  playerState.knock.set(0, 0, 0);
  playerState.air = false;
  playerState.vy = 0;
  playerState.charging = false;
  playerState.charge = 0;
  playerState.pos.set(vehicle.carX, terrainHeight(vehicle.carX, vehicle.carZ), vehicle.carZ);
  playerState.yaw = vehicle.carYaw;
}

export function exitSu7(playerState) {
  vehicle.inCar = false;
  vehicle.driveSpeed = 0;
  const car = { carX: vehicle.carX, carZ: vehicle.carZ, carYaw: vehicle.carYaw };
  const out = carLocalToWorld(-1.05, 0, 0.65, new THREE.Vector3());
  const col = resolvePlayerObstacles(out.x, out.z, { car });
  playerState.pos.x = col.x;
  playerState.pos.z = col.z;
  playerState.pos.y = terrainHeight(col.x, col.z);
  playerState.yaw = carWorldYaw() + Math.PI * 0.45;
  playerState.vel.set(0, 0, 0);
}
