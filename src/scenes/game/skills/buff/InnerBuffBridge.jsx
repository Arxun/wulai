import { useEffect, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { INNER_BUFF_SKILLS } from './buffSkillDefs';
import { innerUnlockStatus } from '../skillUnlocks';
import {
  ensureInnerBuffVisualModule,
  getInnerBuffVisuals,
  subscribeInnerBuffVisuals,
  tickInnerBuffs,
  clearInnerBuffVisuals,
} from './buffSkillRuntime';

/** 内功增益场景桥：推进内功计时/回血回蓝/随身光环跟随，渲染 Eteru 循环特效与受击涟漪。 */
export default function InnerBuffBridge() {
  const [visuals, setVisuals] = useState(() => getInnerBuffVisuals());

  useEffect(() => {
    const unsub = subscribeInnerBuffVisuals(setVisuals);
    // 不在挂载即解析 1.35MB 特效包以免抢进图主线程；延后空闲预取备着，首次放内功时 requestInnerBuff 内 ensure 也会立即加载
    let idleHandle = null;
    // 未习得任何内功增益时不预拉 1.8MB 特效包（省 ~500KB gzip 下载与解析，避开开局模型/立牌抢网）；
    // 首次释放内功时 buffSkillRuntime 内 ensureInnerBuffVisualModule 会立即按需加载。
    const anyInnerLearned = INNER_BUFF_SKILLS.some((d) => innerUnlockStatus(d.id).ok);
    const timer = anyInnerLearned ? setTimeout(() => {
      if (typeof requestIdleCallback === 'function') idleHandle = requestIdleCallback(() => ensureInnerBuffVisualModule(), { timeout: 3000 });
      else ensureInnerBuffVisualModule();
    }, 8000) : null;
    return () => {
      clearTimeout(timer);
      if (idleHandle != null && typeof cancelIdleCallback === 'function') cancelIdleCallback(idleHandle);
      unsub();
      clearInnerBuffVisuals();
    };
  }, []);

  useFrame((_, dt) => {
    tickInnerBuffs(dt);
  });

  return (
    <group name="inner-buff-visuals">
      {visuals.map((item) => (
        <primitive key={item.key} object={item.fx.group} />
      ))}
    </group>
  );
}
