import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import { chapterViewForFrame, invalidateChapterViewFrame } from './castViewFrame';
import Stand from './Stand';
import { getGuestCastStand, tickCastStage } from './castStage';
import { publicUrl } from '../../../lib/publicUrl';
import { terrainHeight } from '../maps/ground';

/**
 * 由 chapterView / castStage 实时位置驱动的立绘：group 常驻挂载，每帧直接写 position 与 visible。
 * 避免 useState 快照漏掉 z 坐标变化或跟随移动时每帧 setState 重渲染。
 */
export function DynamicCastStand({ url, poseField, getPose, height = 1.72 }) {
  const ref = useRef(null);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    // 同帧多个立牌共享一次 chapterView；显式 getPose 接收 frameToken 参数（旧零参回调自动忽略）
    const p = getPose ? getPose(clock.elapsedTime) : chapterViewForFrame(clock.elapsedTime)[poseField];
    g.visible = !!p;
    if (p) g.position.set(p.x, terrainHeight(p.x, p.z), p.z);
  });
  // Stand 常驻挂载随场景预载贴图（不改成按需挂载，避免游戏途中新增 useTexture Suspense 闪烁）
  return (
    <group ref={ref} visible={false}>
      <Stand url={url} position={[0, 0, 0]} height={height} />
    </group>
  );
}

/** 挂在常驻 Hotspots 内，保证全图只此一处每帧推进同行跟随与对话临场归位。 */
export default function CastStageDriver() {
  useFrame((_, dt) => {
    tickCastStage(dt);
    invalidateChapterViewFrame(); // 推进完站位后失效旧快照，后续立牌同帧共享一次最新 chapterView
  });
  return <DynamicCastStand url={publicUrl('/portraits/yardwoman/yardwoman-stand.png')} getPose={() => getGuestCastStand()} />;
}
