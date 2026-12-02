import { gridCircles } from './block';
import { blockRadius } from './kinds';
import { placeLayer } from './place';

const cache = new Map();

/**
 * 按这张图的面积、高度和路，撒一套素材。点和碰撞是同一份，只算一次。
 * layers: { kind, count, seed, minClear, maxSlope, height }
 */
export function dressMap(id, spec) {
  const hit = cache.get(id);
  if (hit) return hit;
  const layers = {};
  const blocks = [];
  for (let i = 0; i < spec.layers.length; i++) {
    const layer = spec.layers[i];
    const pts = placeLayer({
      half: spec.half,
      heightAt: spec.heightAt,
      clearAt: spec.clearAt,
      avoid: spec.avoid,
      edge: spec.edge,
      ...layer,
    });
    layers[layer.kind] = pts;
    const radius = blockRadius(layer.kind);
    if (!radius) continue;
    for (let k = 0; k < pts.length; k++) {
      const p = pts[k];
      blocks.push({ x: p.x, z: p.z, r: radius * p.s });
    }
  }
  const pins = spec.pins || [];
  for (let i = 0; i < pins.length; i++) {
    const pin = pins[i];
    const p = {
      x: pin.x,
      y: spec.heightAt(pin.x, pin.z),
      z: pin.z,
      rot: pin.rot || 0,
      s: pin.s || 1,
      v: 0,
    };
    if (!layers[pin.kind]) layers[pin.kind] = [];
    layers[pin.kind].push(p);
    const radius = blockRadius(pin.kind);
    if (radius) blocks.push({ x: p.x, z: p.z, r: radius * p.s });
  }
  const dress = { layers, grid: gridCircles(blocks) };
  cache.set(id, dress);
  return dress;
}
