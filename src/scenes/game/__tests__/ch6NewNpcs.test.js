import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { CH6_NPC_STANDS, getCh6NpcStands } from '../maps/ch6NpcData';
import * as O from '../maps/ch6-outer/layout';
import * as HO from '../maps/ch6-outer/heightfield';
import { resolvePlayerObstacles as resolveO } from '../maps/ch6-outer/obstacles';
import * as I from '../maps/ch6-inner/layout';
import * as HI from '../maps/ch6-inner/heightfield';
import { resolvePlayerObstacles as resolveI } from '../maps/ch6-inner/obstacles';
import { routeSdf } from '../maps/kit/ch5Network';
import { pickHotspot } from '../story/hotspotPick';

function minRoute(L, x, z) {
  let d = 1e9;
  for (const r of Object.values(L.ROUTES)) d = Math.min(d, routeSdf(r, x, z));
  return d;
}

function standingNear(R, H, x, z, reach = 1.8) {
  for (let dx = -reach; dx <= reach + 1e-6; dx += 0.45) {
    for (let dz = -reach; dz <= reach + 1e-6; dz += 0.45) {
      if (Math.hypot(dx, dz) > reach) continue;
      const px = x + dx;
      const pz = z + dz;
      const r = R(px, pz);
      if (Math.hypot(r.x - px, r.z - pz) < 0.02 && H.edgeOver(px, pz) <= -0.02) return true;
    }
  }
  return false;
}

describe('第六章新 NPC：巡院、管库、核档', () => {
  it('立绘头像文件齐全，尺寸与透明立牌参数对得上', () => {
    for (const npc of Object.values(CH6_NPC_STANDS)) {
      expect(existsSync(`public/portraits/${npc.id}/${npc.id}-stand.png`)).toBe(true);
      expect(existsSync(`public/portraits/${npc.id}/${npc.id}.jpg`)).toBe(true);
      expect(npc.charHfrac).toBeGreaterThan(0.94);
      expect(npc.botPad).toBeGreaterThan(0.015);
    }
  });

  it('三人站在路廊外、不撞现有碰撞，附近能站人说话', () => {
    const patrol = O.LORE_SPOTS.patrolSenior;
    const archive = O.LORE_SPOTS.archiveAttendant;
    const deacon = I.LORE_SPOTS.registryDeacon;

    expect(resolveO(patrol.x, patrol.z).hit).toBe(true);
    expect(resolveO(archive.x, archive.z).hit).toBe(true);
    expect(resolveI(deacon.x, deacon.z).hit).toBe(true);

    expect(minRoute(O, patrol.x, patrol.z)).toBeGreaterThanOrEqual(1.25);
    expect(minRoute(O, archive.x, archive.z)).toBeGreaterThanOrEqual(1.25);
    expect(minRoute(I, deacon.x, deacon.z)).toBeGreaterThanOrEqual(1.1);

    expect(standingNear(resolveO, HO, patrol.x, patrol.z)).toBe(true);
    expect(standingNear(resolveO, HO, archive.x, archive.z)).toBe(true);
    expect(standingNear(resolveI, HI, deacon.x, deacon.z)).toBe(true);

    expect(Math.hypot(patrol.x - O.LORE_SPOTS.sideDoor.x, patrol.z - O.LORE_SPOTS.sideDoor.z)).toBeGreaterThan(8);
    expect(Math.hypot(archive.x - O.LORE_SPOTS.armory.x, archive.z - O.LORE_SPOTS.armory.z)).toBeGreaterThan(4.4);
    expect(Math.hypot(archive.x - O.LORE_SPOTS.woodHorse.x, archive.z - O.LORE_SPOTS.woodHorse.z)).toBeGreaterThan(4.6);
    expect(Math.hypot(deacon.x - I.LORE_SPOTS.paperSlot.x, deacon.z - I.LORE_SPOTS.paperSlot.z)).toBeGreaterThan(4.5);
    expect(Math.hypot(deacon.x - I.LORE_SPOTS.luchen.x, deacon.z - I.LORE_SPOTS.luchen.z)).toBeGreaterThan(8);
  });

  it('站在旧热点上时不会被新 NPC 抢走点击', async () => {
    const { chapter, spots, resetChapterForTests } = await import('../story/chapter1');
    resetChapterForTests();

    chapter.where = 'ch6-outer';
    const outer = spots();
    expect(pickHotspot(outer, O.LORE_SPOTS.sideDoor.x, O.LORE_SPOTS.sideDoor.z)?.id).toBe('ch6SideDoorLamp');
    expect(pickHotspot(outer, O.LORE_SPOTS.armory.x, O.LORE_SPOTS.armory.z)?.id).toBe('ch6ArmoryItems');
    expect(pickHotspot(outer, O.LORE_SPOTS.woodHorse.x, O.LORE_SPOTS.woodHorse.z)?.id).toBe('ch6WoodHorse');
    expect(pickHotspot(outer, O.LORE_SPOTS.patrolSenior.x, O.LORE_SPOTS.patrolSenior.z)?.id).toBe('ch6PatrolSenior');
    expect(pickHotspot(outer, O.LORE_SPOTS.archiveAttendant.x, O.LORE_SPOTS.archiveAttendant.z)?.id).toBe('ch6ArchiveAttendant');

    chapter.where = 'ch6-inner';
    const inner = spots();
    expect(pickHotspot(inner, I.LORE_SPOTS.paperSlot.x, I.LORE_SPOTS.paperSlot.z)?.id).toBe('ch6PaperSlot');
    expect(pickHotspot(inner, I.LORE_SPOTS.registryDeacon.x, I.LORE_SPOTS.registryDeacon.z)?.id).toBe('ch6RegistryDeacon');
    resetChapterForTests();
  });

  it('台词自检通过；巡院不指路茶寮，核档点明道人且不泄露名册写谁', async () => {
    const { checkScript, playScript, SPEAKERS, FLAG_KEYS } = await import('../story/script');
    const { story, advanceTalk, resetStory } = await import('../story/storyStore');
    const { chapter, interact, resetChapterForTests } = await import('../story/chapter1');

    expect(checkScript()).toEqual([]);
    expect(SPEAKERS.patrolSenior.portrait).toContain('/portraits/patrolSenior/patrolSenior.jpg');
    expect(SPEAKERS.archiveAttendant.portrait).toContain('/portraits/archiveAttendant/archiveAttendant.jpg');
    expect(SPEAKERS.registryDeacon.portrait).toContain('/portraits/registryDeacon/registryDeacon.jpg');
    for (const k of ['ch6MetPatrolSenior', 'ch6PatrolLampNoted', 'ch6MetArchiveAttendant', 'ch6MetRegistryDeacon']) {
      expect(FLAG_KEYS).toContain(k);
    }

    const runTalk = () => {
      let guard = 0;
      while (story.talkId && guard < 40) {
        guard += 1;
        advanceTalk();
      }
    };

    resetStory();
    resetChapterForTests();
    chapter.where = 'ch6-outer';
    interact('ch6PatrolSenior');
    const patrolTexts = [];
    while (story.talkId) {
      patrolTexts.push(story.text || '');
      advanceTalk();
    }
    const patrolAll = patrolTexts.join('\n');
    expect(patrolAll).toContain('不许在碑廊乱问名字');
    expect(patrolAll).not.toContain('茶寮');
    expect(chapter.ch6MetPatrolSenior).toBe(true);

    chapter.ch6SideLampDone = true;
    interact('ch6PatrolSenior');
    expect(story.text).toContain('东侧门那盏灯');
    runTalk();
    expect(chapter.ch6PatrolLampNoted).toBe(true);

    interact('ch6ArchiveAttendant');
    const archiveTexts = [];
    while (story.talkId) {
      archiveTexts.push(story.text || '');
      advanceTalk();
    }
    const archiveAll = archiveTexts.join('\n');
    expect(archiveAll).toContain('不写名字');
    expect(archiveAll).not.toContain('茶寮');
    expect(chapter.ch6MetArchiveAttendant).toBe(true);

    chapter.where = 'ch6-inner';
    interact('ch6RegistryDeacon');
    const registryTexts = [];
    while (story.talkId) {
      registryTexts.push(story.text || '');
      advanceTalk();
    }
    const registryAll = registryTexts.join('\n');
    expect(registryAll).toContain('定局仙印');
    expect(registryAll).toContain('替你们躲名册');
    expect(registryAll).not.toContain('晚宁');
    expect(chapter.ch6MetRegistryDeacon).toBe(true);

    interact('ch6RegistryDeacon');
    expect(story.text).toContain('去观后茶寮问观主');
    runTalk();

    resetStory();
    resetChapterForTests();
  });

  it('立牌数据按图取出，外院两人、内院一人', () => {
    expect(getCh6NpcStands('ch6-outer', O).map((s) => s.id)).toEqual(['patrolSenior', 'archiveAttendant']);
    expect(getCh6NpcStands('ch6-inner', I).map((s) => s.id)).toEqual(['registryDeacon']);
  });
});
