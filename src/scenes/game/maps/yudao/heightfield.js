import { normalFrom } from '../normal';

/** 一条往北升高的石阶。南头回半山居，北头过了残影才是松间石阶。 */
export const MAP_SIZE = 56;
export const HALF = MAP_SIZE / 2;
export const BORDER_OUT = 8;
export const SPAWN = [0, 14];
/** 面朝山道上方（-Z）。 */
export const SPAWN_YAW = 0;

/** 山道的中心线：中间微微摆动，两头贴近原本木牌/石碑的位置。 */
export function roadCenterX(z) {
  const env = Math.cos(Math.min(1, Math.abs(z) / 27) * Math.PI * 0.5);
  return (Math.sin(z * 0.21 + 0.4) * 3.1 + Math.sin(z * 0.45 + 1.7) * 0.6) * env;
}

export function terrainHeight(x, z) {
  const dx = Math.abs(x - roadCenterX(z));
  const base = -z * 0.035 + Math.sin(z * 0.16 + 0.7) * 0.18 + Math.cos(x * 0.21 - 0.4) * 0.08;
  const bank = Math.max(0, dx - 3.4);
  const side = Math.min(2.2, bank * 0.07) + Math.sin(x * 0.33 + z * 0.17) * Math.min(0.32, bank * 0.02);
  return base + side;
}

export function terrainNormal(x, z, eps) {
  return normalFrom(terrainHeight, x, z, eps);
}
