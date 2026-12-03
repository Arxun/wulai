import { describe, expect, it } from 'vitest';
import { mapsToWarm } from './preloadGame';

describe('首页预加载', () => {
  it('先预热半山居，再带上最近一档的地图', () => {
    expect(mapsToWarm([])).toEqual(['banshan']);
    expect(mapsToWarm([
      { map: 'yudao', savedAt: 1 },
      null,
      { map: 'songjie', savedAt: 5 },
      { map: 'banshan', savedAt: 2 },
    ], { banshan: true, yudao: true, songjie: true })).toEqual(['banshan', 'songjie']);
    expect(mapsToWarm([{ map: 'banshan', savedAt: 3 }])).toEqual(['banshan']);
    expect(mapsToWarm([{ map: 'missing', savedAt: 9 }], { banshan: true })).toEqual(['banshan']);
  });
});
