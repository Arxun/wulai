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
    ensureInnerBuffVisualModule();
    return () => {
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
