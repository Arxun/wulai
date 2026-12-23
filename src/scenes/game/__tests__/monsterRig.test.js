import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MONSTER_KINDS } from '../monsters/kinds';
import { isRiggedKind, MONSTER_GLB, MONSTER_RIG } from '../monsters/monsterGlb';
import { RIG_ATTACK } from '../monsters/sim';
import { SPOTS } from '../maps/bujian-edge/layout';

const CHAPTER_RIGS = ['moss', 'mite', 'wraith', 'guest', 'pineWraith', 'mistVine', 'woodborer', 'shade', 'brink'];
const LEGION_RIGS = ['pebble', 'fox', 'crow', 'golem', 'oni', 'titan', 'wyrm', 'stone', 'ridgebeast', 'windling', 'talisman', 'talismanElder'];
const EXTERNAL_RIGS = new Set(['fox', 'wyrm', 'ridgebeast', 'windling']);

function readGlbJson(path) {
  const buf = readFileSync(new URL(path, import.meta.url));
  const jsonLen = buf.readUInt32LE(12);
  return JSON.parse(buf.subarray(20, 20 + jsonLen).toString());
}

describe('前三章怪物骨骼模型', () => {
  it('村界外仍摆两只界外游魂，模型走骨骼而不是合批静模', () => {
    expect(SPOTS).toEqual([
      ['brink', 16, 14],
      ['brink', -18, -16],
    ]);
    expect(MONSTER_KINDS.brink.rig).toBe(true);
    expect(isRiggedKind('brink')).toBe(true);
    expect(MONSTER_RIG.brink).toContain('/models/monsters/brink.glb');
    expect(MONSTER_GLB.brink).toBeUndefined();
  });

  it('前三章出场怪都走骨骼，不再收成静模', () => {
    for (const kind of CHAPTER_RIGS) {
      expect(MONSTER_KINDS[kind].rig, kind).toBe(true);
      expect(isRiggedKind(kind), kind).toBe(true);
      expect(MONSTER_RIG[kind], kind).toContain(`/models/monsters/${kind}.glb`);
      expect(MONSTER_GLB[kind], kind).toBeUndefined();
    }
  });

  it('每只前三章怪的 glb 都有蒙皮、顶点色和三段动作', () => {
    for (const kind of CHAPTER_RIGS) {
      const gltf = readGlbJson(`../../../../public/models/monsters/${kind}.glb`);
      expect(gltf.skins?.length, kind).toBeGreaterThan(0);
      expect(gltf.animations.map((clip) => clip.name).sort(), kind).toEqual(['Attack', 'Idle', 'Walk']);
      const attrs = gltf.meshes[0].primitives[0].attributes;
      expect(attrs.JOINTS_0, kind).toBeGreaterThanOrEqual(0);
      expect(attrs.WEIGHTS_0, kind).toBeGreaterThanOrEqual(0);
      expect(attrs.COLOR_0, kind).toBeGreaterThanOrEqual(0);
    }
  });

  it('第四~五程新怪全部走骨骼模型，且只有 Idle / Walk / Attack 三段动作', () => {
    for (const kind of LEGION_RIGS) {
      expect(MONSTER_KINDS[kind]?.rig, kind).toBe(true);
      expect(isRiggedKind(kind), kind).toBe(true);
      expect(MONSTER_RIG[kind], kind).toContain(`/models/monsters/${kind}.glb`);
      expect(MONSTER_GLB[kind], kind).toBeUndefined();
      const gltf = readGlbJson(`../../../../public/models/monsters/${kind}.glb`);
      expect(gltf.skins?.length, kind).toBeGreaterThan(0);
      expect(gltf.animations.map((clip) => clip.name).sort(), kind).toEqual(['Attack', 'Idle', 'Walk']);
      if (EXTERNAL_RIGS.has(kind)) {
        // 外部底座保留自己的配色或贴图：雾狸用材质色，赤鳞魇龙用贴图。
        expect(gltf.materials?.length, kind).toBeGreaterThan(0);
        const texture = (gltf.textures?.length ?? 0) > 0;
        const color = gltf.materials.some((m) => {
          const f = m.pbrMetallicRoughness?.baseColorFactor;
          return Array.isArray(f) && (f[0] < 0.98 || f[1] < 0.98 || f[2] < 0.98);
        });
        expect(texture || color, kind).toBe(true);
      } else {
        expect(gltf.meshes[0].primitives[0].attributes.COLOR_0, kind).toBeGreaterThanOrEqual(0);
      }
    }
    expect(MONSTER_RIG.wyrm).toContain('wyrm.glb');
    expect(MONSTER_KINDS.talisman.name).toBe('岁签小妖');
    expect(MONSTER_KINDS.talismanElder.name).toBe('大岁签');
  });

  it('第四程石脊兽、风灵与第五程岁签已经摆进地图', async () => {
    const { luanshiMonsters } = await import('../maps/ch4-luanshi/spawns');
    const { tingfengMonsters } = await import('../maps/ch4-tingfeng/spawns');
    const { marketAMonsters } = await import('../maps/ch5-market-a/spawns');
    const { marketBMonsters } = await import('../maps/ch5-market-b/spawns');
    expect(new Set(luanshiMonsters().map((m) => m.kind))).toEqual(new Set(['ridgebeast', 'windling']));
    expect(new Set(tingfengMonsters().map((m) => m.kind))).toEqual(new Set(['ridgebeast', 'windling']));
    expect(marketAMonsters().filter((m) => m.kind === 'talisman').length).toBeGreaterThanOrEqual(4);
    expect(marketAMonsters().some((m) => m.kind === 'talismanElder')).toBe(true);
    expect(marketBMonsters().filter((m) => m.kind === 'talisman').length).toBeGreaterThanOrEqual(4);
    expect(marketBMonsters().some((m) => m.kind === 'talismanElder')).toBe(true);
  });

  it('界外游魂仍保留人形手臂骨骼', () => {
    const gltf = readGlbJson('../../../../public/models/monsters/brink.glb');
    const joints = gltf.skins[0].joints.map((i) => gltf.nodes[i].name);
    expect(joints).toEqual(expect.arrayContaining(['Root', 'Head', 'UpperArm.L', 'UpperArm.R', 'Hand.L', 'Hand.R']));
  });

  it('攻击判定落在推出那一帧，不改原来的冷却', () => {
    expect(RIG_ATTACK.hit).toBeCloseTo(16 / 30, 5);
    expect(RIG_ATTACK.dur).toBeCloseTo(28 / 30, 5);
    expect(MONSTER_KINDS.brink.cd).toBe(1.2);
    expect(MONSTER_KINDS.brink.atk).toBe(38);
    expect(MONSTER_KINDS.guest.cd).toBe(1.6);
    expect(MONSTER_KINDS.moss.atk).toBe(6);
  });
});
