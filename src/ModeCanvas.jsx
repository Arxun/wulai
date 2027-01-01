import { OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { Suspense, lazy, useLayoutEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { MODES, resolveLowPolyHero } from './config/modes';
import { urlParam } from './lib/hooks/useUrlParams';
import { buildCanvasGlOptions } from './scenes/game/lib/gpuAccel';
import { CanvasSelfHealBoundary } from './scenes/game/lib/ResilientModelBoundary';

const GameCanvasInner = lazy(() => import('./scenes/game/GameCanvasInner'));
const LowPolyScene = lazy(() => import('./scenes/lowpoly/LowPolyScene'));
const lowPolyHero = resolveLowPolyHero(urlParam.string('hero'));

/**
 * 游戏 / 低多边形三维画布模式视图（从 App.jsx 拆出懒加载）：
 * 让纯首页 HomeScreen 首屏不再静态 import Canvas / OrbitControls / THREE，无需在进游戏前下载与解析 Three/R3F/drei。
 */
export default function ModeCanvas({ mode, autoRotate, controlsRef, canvasKey = 'normal', mobileLayoutSync = false, rigAction, rigWeapon }) {
  const cfg = MODES[mode];
  const isGame = mode === 'game';
  const [perf, setPerf] = useState(null);

  useLayoutEffect(() => {
    if (!isGame) {
      setPerf(null);
      return undefined;
    }
    let alive = true;
    let unsub = null;
    import('./scenes/game/config/perf').then((m) => {
      if (!alive) return;
      setPerf(m.getGamePerf());
      unsub = m.subscribeQualityMode(() => setPerf(m.getGamePerf()));
    });
    return () => {
      alive = false;
      if (unsub) unsub();
    };
  }, [isGame, mobileLayoutSync]);

  const glOptions = useMemo(
    () =>
      buildCanvasGlOptions({
        antialias: isGame ? !mobileLayoutSync : true,
        preserveDrawingBuffer: !isGame,
        alpha: !isGame,
        // 几猫同款：材质里做 ACES，不再开一条后处理通道
        ...(isGame
          ? { toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.08 }
          : {}),
      }),
    [isGame, mobileLayoutSync],
  );

  return (
    <CanvasSelfHealBoundary>
      <Canvas
        key={isGame ? `${mode}-${canvasKey}` : mode}
        shadows={isGame ? 'soft' : mode === 'lowpoly'}
        dpr={isGame && perf ? perf.dpr : isGame ? [1, 1.5] : [1, 2]}
        camera={cfg.camera}
        gl={glOptions}
        resize={{ scroll: false, debounce: { scroll: 0, resize: 0 } }}
        onCreated={({ gl, invalidate }) => {
          // 允许浏览器在 GPU 抖动后恢复 WebGL 上下文，恢复后触发重绘
          const el = gl?.domElement;
          if (el) {
            el.addEventListener('webglcontextlost', (e) => { e.preventDefault(); }, false);
            el.addEventListener('webglcontextrestored', () => { invalidate(); }, false);
          }
        }}
        style={{ display: 'block', width: '100%', height: '100%' }}
      >
        {isGame && (
          <Suspense fallback={null}>
            <GameCanvasInner mobileLayoutSync={mobileLayoutSync} />
          </Suspense>
        )}
        {mode === 'lowpoly' && (
          <Suspense fallback={null}>
            <LowPolyScene hero={lowPolyHero} rigAction={rigAction} rigWeapon={rigWeapon} />
            <OrbitControls
              ref={controlsRef}
              makeDefault
              target={cfg.target}
              enableDamping
              autoRotate={autoRotate}
              autoRotateSpeed={1.2}
              minDistance={0.8}
              maxDistance={10}
              maxPolarAngle={Math.PI / 2 + 0.15}
            />
          </Suspense>
        )}
      </Canvas>
    </CanvasSelfHealBoundary>
  );
}
