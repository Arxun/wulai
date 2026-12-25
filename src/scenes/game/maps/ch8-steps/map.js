import { defineMap } from '../kit/describe';
import { MAP_ENV } from './env';
import { resolveDriveBlockers, resolvePlayerObstacles } from './obstacles';
import Scene from './Scene';
import { BORDER_OUT, HALF, SPAWN, SPAWN_DIST, SPAWN_PITCH, SPAWN_YAW, terrainHeight, terrainNormal } from './heightfield';
import { stepsMonsters } from './spawns';
import { VEHICLE_SPAWN } from './layout';

export default defineMap({
  id: 'ch8-steps',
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
  buildMonsters: stepsMonsters,
  vehicleSpawn: () => VEHICLE_SPAWN,
});
