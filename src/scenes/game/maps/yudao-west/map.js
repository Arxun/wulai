import { defineMap } from '../kit/describe';
import { MAP_ENV } from './env';
import { resolveDriveBlockers, resolvePlayerObstacles } from './obstacles';
import Scatter from './Scatter';
import Scene from './Scene';
import { BORDER_OUT, HALF, SPAWN, SPAWN_YAW, terrainHeight, terrainNormal } from './heightfield';
import { westMonsters } from './spawns';

/** 山道西 · 倒木边的雨蘑菇。 */
export default defineMap({
  id: 'yudao-west',
  env: MAP_ENV,
  half: HALF,
  borderOut: BORDER_OUT,
  spawn: SPAWN,
  spawnYaw: SPAWN_YAW,
  terrainHeight,
  terrainNormal,
  resolvePlayerObstacles,
  resolveDriveBlockers,
  GameTerrain: Scene,
  Scatter,
  buildMonsters: westMonsters,
});
