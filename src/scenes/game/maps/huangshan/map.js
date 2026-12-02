import { defineMap } from '../kit/describe';
import { MAP_ENV } from './env';
import { resolveDriveBlockers, resolvePlayerObstacles, SU7_SPAWN } from './obstacles';
import GameTerrain from './GameTerrain';
import Scatter from './Scatter';
import { BORDER_OUT, HALF, SPAWN, groundMeshHeight, terrainHeight, terrainNormal } from './heightfield';
import { buildMonsters, pickSpot } from './pack';

/** 黄山步道 · 有可见地形网格。车停在这儿，怪也只在这张图刷。 */
export default defineMap({
  id: 'huangshan',
  env: MAP_ENV,
  half: HALF,
  borderOut: BORDER_OUT,
  spawn: SPAWN,
  terrainHeight,
  terrainNormal,
  resolvePlayerObstacles,
  resolveDriveBlockers,
  GameTerrain,
  Scatter,
  buildMonsters,
  pickMonsterSpot: pickSpot,
  groundMeshHeight,
  vehicleSpawn: SU7_SPAWN,
});
