import { describe, expect, it } from 'vitest';
import { pickHotspot } from '../story/hotspotPick';

describe('pickHotspot', () => {
  const list = [
    { id: 'zhou', label: '货郎老周', x: 6.0, z: 4.7 },
    { id: 'zhouBasket', label: '货筐', x: 7.45, z: 4.15, priority: 1 },
    { id: 'zhouRope', label: '红绳', x: 6.3, z: 5.5, priority: 1 },
    { id: 'zhouSalt', label: '盐包', x: 6.4, z: -7.4, priority: 1 },
  ];

  it('地面拾取物在近身时优先于旁边的老周', () => {
    expect(pickHotspot(list, 7.3, 4.2)?.id).toBe('zhouBasket');
    expect(pickHotspot(list, 6.3, 5.35)?.id).toBe('zhouRope');
  });

  it('走远一点仍然可以和老周交互', () => {
    expect(pickHotspot(list, 4.9, 4.7)?.id).toBe('zhou');
  });

  it('不在范围内返回 null，盐包仍可单独拾取', () => {
    expect(pickHotspot(list, 0, 0)).toBeNull();
    expect(pickHotspot(list, 6.4, -7.2)?.id).toBe('zhouSalt');
  });
});
