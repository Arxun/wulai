import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { urlParam } from '../../../../lib/hooks/useUrlParams';
import { setAttackRestraint } from '../../skills';
import { loadCh8Module } from '../../story/ch8Bridge';
import { bloodseaRestraintActive, noteBloodseaAttackRestrained } from '../../story/bloodseaRite';
import { getMonsterPack } from '../../monsters/pack';
import { setLordTarget } from '../../story/bloodseaBoss';
import BloodseaLordFx from './BloodseaLordFx';
import { BLOOD_SWORD_SPOT, BLOOD_VEST_SPOT, POINTS, QINGWU_POS, RETREAT_START, walkSdf } from './layout';
import { terrainHeight } from './heightfield';

/**
 * 血海剧情/机制导演（挂在 Canvas 内，属于 ch8-bloodsea 懒加载分包）。
 * 通过 ch8Bridge 动态加载 chapter8 逻辑 chunk；卸载时注销钩子与运行态，带 alive 守卫防异步竞态。
 */
export default function BloodseaDirector() {
  const drill = urlParam.bool('drill');
  const modRef = useRef(null);

  useEffect(() => {
    let alive = true;
    let attached = false;
    loadCh8Module().then((mod) => {
      if (!alive) return;
      modRef.current = mod;
      mod.registerCh8Runtime({
        points: {
          rift: { x: POINTS.fallRim.x, z: POINTS.fallRim.z },
          qingwu: { x: QINGWU_POS.x, z: QINGWU_POS.z },
          sword: { x: BLOOD_SWORD_SPOT.x, z: BLOOD_SWORD_SPOT.z },
          vest: { x: BLOOD_VEST_SPOT.x, z: BLOOD_VEST_SPOT.z },
          retreat: { x: RETREAT_START.x, z: RETREAT_START.z },
        },
        terrainHeight,
        walkSdf,
      });
      setAttackRestraint(() => {
        if (!bloodseaRestraintActive()) return false;
        noteBloodseaAttackRestrained();
        return true;
      });
      const wasEntered = Boolean(mod.getCh8().CH08_entered_bloodsea);
      mod.enterCh8Scene({ drill, mapId: 'ch8-bloodsea' });
      if (drill && !wasEntered) {
        mod.moveCh8Player(0, 9.2, 0, true); // 试玩首次直达主战区观察位，走两步即可叫晚宁开打
        mod.ch8Toast('已配试玩身板 Lv.60（Q 喝还魂丹）；主战区是晚宁，西北青色灯柱进迷宫支线，东北角残门去退路', 7.0);
      } else if (drill) {
        mod.ch8Toast('已落在门内落点；东北角顶层残门通退路逃亡（试玩可直通）', 4.0);
      }
      attached = true;
    }).catch((err) => {
      console.error('[ch8] 章节逻辑模块加载失败', err);
    });

    return () => {
      alive = false;
      modRef.current = null;
      setAttackRestraint(null);
      if (attached) {
        // 动态 import 同一模块引用，清运行态（卸载安全）
        import('../../story/chapter8').then((m) => m.clearCh8Runtime()).catch(() => {});
      }
    };
  }, [drill]);

  const lordTargetRef = useRef(null);
  useFrame((_, delta) => {
    if (!lordTargetRef.current) {
      lordTargetRef.current = getMonsterPack().find((m) => m.bossAi === 'ch8Lord') || null;
    }
    if (lordTargetRef.current) setLordTarget(lordTargetRef.current);
    if (modRef.current) modRef.current.tickCh8Director(Math.min(delta, 0.1), { mapId: 'ch8-bloodsea', drill });
  });

  return <BloodseaLordFx />;
}
