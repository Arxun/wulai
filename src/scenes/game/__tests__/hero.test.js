import { describe, expect, it } from 'vitest';
import { HERO } from '../hero/def';

describe('主角 hero/', () => {
  it('小武元数据', () => {
    expect(HERO.id).toBe('xiaowu');
    expect(HERO.name).toBeTruthy();
    expect(HERO.height).toBeGreaterThan(1.5);
  });
});
