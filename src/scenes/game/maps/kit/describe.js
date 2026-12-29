/**
 * 地图描述符。每张图按同一份规格写成，形状由这里兜住，
 * 免得哪张图漏一个字段，进场才发现是 undefined。
 *
 * 规格里的字段名用小写，描述符对外仍是大写的常量名，
 * 运行时读 `loadedMap().HALF` 的那些地方不用改。
 */

/** 这张图不能开车，开车时当没撞到东西。 */
const NO_DRIVE = (x, z) => ({ x, z, nx: 0, nz: 0, hit: false });

export function defineMap(spec) {
  return {
    id: spec.id,
    MAP_ENV: spec.env,
    HALF: spec.half,
    BORDER_OUT: spec.borderOut,
    SPAWN: spec.spawn,
    SPAWN_YAW: spec.spawnYaw ?? Math.PI,
    SPAWN_PITCH: spec.spawnPitch,
    SPAWN_DIST: spec.spawnDist,
    terrainHeight: spec.terrainHeight,
    terrainNormal: spec.terrainNormal,
    resolvePlayerObstacles: spec.resolvePlayerObstacles,
    resolveDriveBlockers: spec.resolveDriveBlockers ?? NO_DRIVE,
    cameraObstacles: spec.cameraObstacles ?? null,
    GameTerrain: spec.GameTerrain,
    Scatter: spec.Scatter ?? null,
    buildMonsters: spec.buildMonsters ?? (() => []),
    pickMonsterSpot: spec.pickMonsterSpot ?? null,
    groundMeshHeight: spec.groundMeshHeight ?? null,
    vehicleSpawn: spec.vehicleSpawn ?? null,
  };
}
