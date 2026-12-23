import { defineMap } from '../kit/describe';
import { MAP_ENV } from './env';
import { resolveDriveBlockers, resolvePlayerObstacles } from './obstacles';
import Scatter from './Scatter';
import Scene from './Scene';
import { BORDER_OUT, HALF, SPAWN, SPAWN_DIST, SPAWN_PITCH, SPAWN_YAW, terrainHeight, terrainNormal } from './heightfield';
import { cloudroadMonsters } from './spawns';

export default defineMap({
  id: 'ch6-cloudroad',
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
  buildMonsters: cloudroadMonsters,
});
