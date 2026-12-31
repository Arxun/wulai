import { activeMap, loadedMap } from './registry';

/** 脚下高度。图还没进来时先当平地，避免存档和掉落在加载前炸掉。 */
export function terrainHeight(x, z) {
  const map = loadedMap();
  return map ? map.terrainHeight(x, z) : 0;
}

/** 贴着可见地面。黄山有网格插值，别的图就用高度场。 */
export function surfaceHeight(x, z) {
  const map = loadedMap();
  if (map?.groundMeshHeight) return map.groundMeshHeight(x, z);
  return terrainHeight(x, z);
}

/** 可见地面网格的高度。这张图没有网格（别的图都用高度场）就返回 null。 */
export function groundMeshHeight(x, z) {
  const map = loadedMap();
  return map?.groundMeshHeight ? map.groundMeshHeight(x, z) : null;
}

/** 车停在哪。这车目前只在黄山步道停，别的图没有。 */
export function vehicleSpawn() {
  const map = loadedMap();
  const raw = map?.vehicleSpawn ?? null;
  if (!raw) return null;
  return typeof raw === 'function' ? raw() : raw; // 兼容描述符导出函数形式（如 ch8-steps）与普通对象形式
}

/**
 * 怪复活时落在哪。这张图不挑地方就返回 null，调用方就地复活。
 */
export function pickMonsterSpot(rnd, spec) {
  const map = loadedMap();
  if (map?.pickMonsterSpot) return map.pickMonsterSpot(rnd, spec);
  return null;
}

export function terrainNormal(x, z, eps) {
  return activeMap().terrainNormal(x, z, eps);
}

export function mapHalf() {
  const map = loadedMap();
  return map ? map.HALF : 130;
}

export function mapBorder() {
  const map = loadedMap();
  return map ? map.BORDER_OUT : 64;
}

export function mapSpawn() {
  return activeMap().SPAWN;
}

export function resolvePlayerObstacles(x, z, opts) {
  return activeMap().resolvePlayerObstacles(x, z, opts);
}

export function resolveDriveBlockers(x, z, yaw) {
  const map = loadedMap();
  if (map?.resolveDriveBlockers) return map.resolveDriveBlockers(x, z, yaw);
  return { x, z, nx: 0, nz: 0, hit: false };
}

const NO_CAMERA_OBSTACLES = Object.freeze([]);

/** 相机防穿墙实心盒列表（没有声明的地图返回共享只读空数组，不改变旧图镜头行为） */
export function cameraObstacles() {
  const map = loadedMap();
  return map?.cameraObstacles ? map.cameraObstacles() : NO_CAMERA_OBSTACLES;
}
