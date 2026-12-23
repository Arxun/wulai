import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { POTIONS, POTION_ORDER } from '../stores/combatStore';
import { ACCESSORIES, ACCESSORY_ORDER, ARMORS, ARMOR_ORDER, BUFF_ITEMS, BUFF_ORDER } from '../stores/itemDefs';
import { WEAPON_ORDER } from '../stores/combatStore';
import { hasPickupModel, pickupSpec } from '../equipment/pickupModels';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../../../..');

function readGlbJson(path) {
  const buf = readFileSync(path);
  const len = buf.readUInt32LE(12);
  return JSON.parse(buf.subarray(20, 20 + len).toString());
}

describe('可拾取道具 pickupModels', () => {
  it('五档恢复药、四种增益药、五种饰品、七件衣甲都有专属小模型', () => {
    const ids = [
      ...POTION_ORDER,
      ...BUFF_ORDER,
      ...ACCESSORY_ORDER,
      ...ARMOR_ORDER,
    ];
    for (const id of ids) {
      const spec = pickupSpec(id);
      expect(spec, id).toBeTruthy();
      expect(hasPickupModel(id), id).toBe(true);
      expect(spec.height, id).toBeGreaterThan(0.15);
      const file = resolve(ROOT, `public/models/items/${spec.file}.glb`);
      expect(existsSync(file), spec.file).toBe(true);
      const gltf = readGlbJson(file);
      const attrs = gltf.meshes?.[0]?.primitives?.[0]?.attributes;
      expect(attrs?.COLOR_0, spec.file).toBeGreaterThanOrEqual(0);
      expect(attrs?.POSITION, spec.file).toBeGreaterThanOrEqual(0);
    }
  });

  it('药品名称与模型映射没有串味', () => {
    expect(pickupSpec('hp').file).toBe('potion-hp');
    expect(pickupSpec('hpMid').file).toBe('potion-hpMid');
    expect(pickupSpec('hpBig').file).toBe('potion-hpBig');
    expect(pickupSpec('mp').file).toBe('potion-mp');
    expect(pickupSpec('mpBig').file).toBe('potion-mpBig');
    expect(pickupSpec('zhouKnot').file).toBe('acc-zhouKnot');
    expect(pickupSpec('xiaomanSpool').file).toBe('acc-xiaomanSpool');
    expect(pickupSpec('giantSoup').file).toBe('buff-giantSoup');
    expect(POTIONS.hp.name).toBe('回血丹');
    expect(ARMORS.strawCloak.name).toBe('旧蓑衣');
    expect(ACCESSORIES.oldDreamLamp.name).toBe('旧梦灯');
    expect(BUFF_ITEMS.focusIncense.name).toBe('凝神香');
  });

  it('武器还留给原来的武器几何，不会被道具模型抢走', () => {
    for (const id of WEAPON_ORDER) expect(hasPickupModel(id), id).toBe(false);
  });
});
