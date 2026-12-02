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
  const map = activeMap();
  if (map.resolveDriveBlockers) return map.resolveDriveBlockers(x, z, yaw);
  return { x, z, nx: 0, nz: 0, hit: false };
}
