import { Suspense, useEffect, useLayoutEffect, useState } from 'react';
import { useThree } from '@react-three/fiber';
import GameLoadReporter from './GameLoadReporter';
import GameScene from './GameScene';
import { releaseSceneGpu } from './lib/releaseSceneGpu';
import MobileCanvasResize from './mobile/MobileCanvasResize';
import { noteGameLoadStage } from './stores/gameLoadingStore';
import { world } from './stores/combatStore';

/**
 * 菜单暂停（world.paused）或页面切后台时把主场景切到 demand 按需渲染并冻结阴影自动重绘；
 * 恢复时切回 always 并置脏阴影。恢复逻辑放在 React effect 中驱动，确保 demand 停帧后一定能可靠唤醒。
 */
function PauseRenderBridge() {
  const gl = useThree((s) => s.gl);
  const setFrameloop = useThree((s) => s.setFrameloop);
  const invalidate = useThree((s) => s.invalidate);
  const [paused, setPaused] = useState(() => Boolean(world.paused || (typeof document !== 'undefined' && document.hidden)));

  useEffect(() => {
    const readP = () => Boolean(world.paused || (typeof document !== 'undefined' && document.hidden));
    const id = setInterval(() => {
      const p = readP();
      setPaused((prev) => (prev === p ? prev : p));
    }, 100);
    const onVis = () => setPaused(readP());
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(id);
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  useEffect(() => {
    if (paused) {
      gl.shadowMap.autoUpdate = false;
      gl.shadowMap.needsUpdate = false;
      setFrameloop('demand');
      invalidate();
    } else {
      gl.shadowMap.autoUpdate = true;
      gl.shadowMap.needsUpdate = true;
      setFrameloop('always');
      invalidate();
    }
  }, [paused, gl, setFrameloop, invalidate]);

  return null;
}

/** 武来 Canvas 内层（lazy 整块加载，与 lowpoly 分离） */
export default function GameCanvasInner({ mobileLayoutSync = false }) {
  const scene = useThree((s) => s.scene);

  useLayoutEffect(() => {
    noteGameLoadStage('canvas');
  }, []);

  // 必须是 layout 清理：此时子树的 three 对象还没被摘下，遍历得到完整场景
  useLayoutEffect(() => () => releaseSceneGpu(scene), [scene]);

  return (
    <>
      {mobileLayoutSync && <MobileCanvasResize />}
      <PauseRenderBridge />
      <GameLoadReporter />
      <Suspense fallback={null}>
        <GameScene />
      </Suspense>
    </>
  );
}
