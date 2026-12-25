import { useEffect, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { world, combat, floats } from '../../stores/combatStore';
import { story } from '../../story/storyStore';
import { getMonsterPack } from '../../monsters/pack';
import { enterMap, getMapId } from '../../maps/registry';
import { getPlayerState } from '../../stores/gameSession';
import { terrainHeight } from '../../maps/ground';
import { ETERU_SKILL_DEFS } from './eteruSkillDefs';
import { resolveBoundSkillCode, getEteruKeyCodes, setEteruKeyCode, resetEteruKeyCodes } from '../keybinds';
import InnerBuffBridge from '../buff/InnerBuffBridge';
import { requestInnerBuff, getInnerBuffVisuals } from '../buff/buffSkillRuntime';
import { INNER_BUFF_SKILLS } from '../buff/buffSkillDefs';
import {
  configureEteruVisuals,
  getEteruRenderSnapshot,
  requestEteruSkill,
  subscribeEteruRuns,
  tickEteruRuntime,
  clearAllEteruRuntime,
} from './eteruSkillRuntime';

/**
 * Eteru 1–6 术法的场景挂载与键盘桥接（Apache-2.0 视觉包按需动态加载）。
 * 伤害参数、蓝耗、CD、范围与判定全部在 eteruSkillDefs.js / eteruSkillRuntime.js；
 * 手机端通过 MobileSpellWheel 直接调 requestEteruSkill(key) 走同一条释放路径。
 */

// 6 个技能的施法动作（与 ETERU_SKILL_DEFS 顺序一一对应；保留字面量以便自检）
// 按技能 id 绑定施法动作（不按数组下标，任何增删/热更新都不会错位或 undefined；保留字面量供自检）
const CAST_BY_ID = {
  windSlash: { cast: 'SealCast' }, // 1 风刃斩
  frostNova: { cast: 'SealCast' }, // 2 冰霜新星
  thunderStorm: { cast: 'MountainCast' }, // 3 雷暴落顶
  skyRend: { cast: 'MountainCast' }, // 4 裂天斩
  frostTwin: { cast: 'SealCast' }, // 5 霜岚·双刃
  meteorFall: { cast: 'MountainCast' }, // 6 陨石天降
};

const CAST_BY_CODE = Object.fromEntries(
  ETERU_SKILL_DEFS.map((d) => [d.code, (CAST_BY_ID[d.id] && CAST_BY_ID[d.id].cast) || 'SealCast']),
);

configureEteruVisuals({
  castByCode: CAST_BY_CODE,
  castById: Object.fromEntries(Object.entries(CAST_BY_ID).map(([k, v]) => [k, v.cast])),
  attachCast(run) {
    world.cast = run.cast;
  },
});

function ScorchPit({ pit }) {
  let y = 0.08;
  try {
    y = terrainHeight(pit.x, pit.z) + 0.08;
  } catch {
    // 地形未就绪时用略高偏移
  }
  return (
    <group position={[pit.x, y, pit.z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[pit.r, 40]} />
        <meshBasicMaterial color="#ff6a26" transparent opacity={0.16} depthWrite={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <ringGeometry args={[pit.r * 0.92, pit.r, 48]} />
        <meshBasicMaterial color="#ffb04a" transparent opacity={0.42} depthWrite={false} />
      </mesh>
    </group>
  );
}

export default function EteruSkillFx() {
  const [snap, setSnap] = useState(() => getEteruRenderSnapshot());

  useEffect(() => {
    window.__eteru = {
      defs: ETERU_SKILL_DEFS,
      request: requestEteruSkill,
      snapshot: getEteruRenderSnapshot,
      pack: getMonsterPack,
      enterMap,
      getMapId,
      getPlayer: () => getPlayerState(),
      terrainY: (x, z) => { try { return terrainHeight(x, z); } catch { return 0; } },
      innerBuffs: INNER_BUFF_SKILLS,
      requestInnerBuff,
      innerBuffVisualCount: () => getInnerBuffVisuals().length,
      innerBuffVisuals: () => getInnerBuffVisuals(),
      getKeyCodes: getEteruKeyCodes,
      setKeyCode: setEteruKeyCode,
      resetKeyCodes: resetEteruKeyCodes,
      world,
      combat,
      floats,
      story,
    };
    const unsub = subscribeEteruRuns(() => setSnap(getEteruRenderSnapshot()));
    const onKeyDown = (event) => {
      if (event.defaultPrevented || event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) return;
      const hit = resolveBoundSkillCode(event.code);
      if (!hit) return;
      event.preventDefault();
      if (hit.kind === 'inner') {
        const d = INNER_BUFF_SKILLS[hit.index];
        // 内功增益瞬发：内部检查对话开启/暂停/死亡/在车上/蓝耗与各自 CD
        if (d) requestInnerBuff(d.id);
        return;
      }
      const def = ETERU_SKILL_DEFS[hit.index];
      if (!def) return;
      // 统一释放函数内部会检查对话开启/暂停/死亡/在车上/蓝耗与 CD（对话选选项时不会误放 1–4 号术法）
      requestEteruSkill(def.key);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      unsub();
      window.removeEventListener('keydown', onKeyDown);
      clearAllEteruRuntime();
    };
  }, []);

  useFrame((_, dt) => {
    tickEteruRuntime(dt);
  });

  return (
    <group>
      <InnerBuffBridge />
      {snap.runs.map((run) =>
        run.items.map((item, i) => (
          <primitive key={`${run.id}:${item.stage.id}:${i}`} object={item.fx.group} />
        )),
      )}
      {snap.pits.map((pit, i) => (
        <ScorchPit key={`pit:${i}:${Math.round(pit.x * 10)}:${Math.round(pit.z * 10)}`} pit={pit} />
      ))}
    </group>
  );
}
