import { defineMap } from '../kit/describe';
import { MAP_ENV } from './env';
import { cameraObstacles, resolveDriveBlockers, resolvePlayerObstacles } from './obstacles';
import Scene from './Scene';
import { BORDER_OUT, HALF, SPAWN, SPAWN_DIST, SPAWN_PITCH, SPAWN_YAW, terrainHeight, terrainNormal } from './heightfield';
import { nightroadMonsters } from './spawns';

export default defineMap({
  id: 'ch5-nightroad',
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
  buildMonsters: nightroadMonsters,
});
