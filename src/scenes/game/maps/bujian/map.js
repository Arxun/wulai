import { defineMap } from '../kit/describe';
import { MAP_ENV } from './env';
import { cameraObstacles, resolveDriveBlockers, resolvePlayerObstacles } from './obstacles';
import Scatter from './Scatter';
import Scene from './Scene';
import { BORDER_OUT, HALF, SPAWN, SPAWN_DIST, SPAWN_PITCH, SPAWN_YAW, terrainHeight, terrainNormal } from './heightfield';
import { villageMonsters } from './spawns';

/** 不见村 · 雾薄处的夹缝村子。村北接黄山步道。 */
export default defineMap({
  id: 'bujian',
  env: MAP_ENV,
  half: HALF,
  borderOut: BORDER_OUT,
  spawn: SPAWN,
  spawnYaw: SPAWN_YAW,
  spawnPitch: SPAWN_PITCH,
  spawnDist: SPAWN_DIST,
  terrainHeight,
  terrainNormal,
  resolvePlayerObstacles,
  resolveDriveBlockers,
  cameraObstacles,
  GameTerrain: Scene,
  Scatter,
  buildMonsters: villageMonsters,
});
