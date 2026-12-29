import { GateSceneBody } from '../Ch10World';
import { terrainHeight, GRID_X, GRID_Z } from './heightfield';

export default function Scene() {
  return <GateSceneBody terrainHeight={terrainHeight} gridX={GRID_X} gridZ={GRID_Z} />;
}
