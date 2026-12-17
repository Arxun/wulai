import { defineMap } from '../kit/describe';
import { MAP_ENV } from './env';
import { resolveDriveBlockers, resolvePlayerObstacles } from './obstacles';
import Scatter from './Scatter';
import Scene from './Scene';
import { BORDER_OUT, HALF, SPAWN, SPAWN_DIST, SPAWN_PITCH, SPAWN_YAW, terrainHeight, terrainNormal } from './heightfield';
import { songMonsters } from './spawns';

/** 松间石阶 · 雨停后的松林，一级级往上。 */
export default defineMap({
  id: 'songjie',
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
  GameTerrain: Scene,
  Scatter,
  buildMonsters: songMonsters,
});
