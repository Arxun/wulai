import { defineMap } from '../kit/describe';
import { MAP_ENV } from './env';
import { resolveDriveBlockers, resolvePlayerObstacles } from './obstacles';
import Scatter from './Scatter';
import Scene from './Scene';
import { BORDER_OUT, HALF, SPAWN, SPAWN_YAW, terrainHeight, terrainNormal } from './heightfield';
import { edgeMonsters } from './spawns';

/** 村界外 · 荒坡。三处符印和界外游魂在这里。 */
export default defineMap({
  id: 'bujian-edge',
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
  buildMonsters: edgeMonsters,
});
