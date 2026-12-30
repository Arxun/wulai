import { useEffect, useState } from 'react';
import { useFrame } from '@react-three/fiber';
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
    const timer = setTimeout(() => {
      if (typeof requestIdleCallback === 'function') idleHandle = requestIdleCallback(() => ensureInnerBuffVisualModule(), { timeout: 2000 });
      else ensureInnerBuffVisualModule();
    }, 4000);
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
