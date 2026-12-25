import { useFrame } from '@react-three/fiber';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { prefetchSu7 } from '../../lib/prefetchSu7';
import { runWhenIdle } from './lib/runWhenIdle';
import { getMapId, subscribeMap } from './maps/registry';
import { hasSu7 } from './story/ride';
import { getGameLoadingState, subscribeGameLoading } from './stores/gameLoadingStore';

const GameEnvironment = lazy(() => import('./GameEnvironment'));
const Su7Block = lazy(() => import('./vehicles/su7/Su7Deferred'));

/**
 * 进图后在 idle 里挂上环境光。SU7 的文件再晚一点、低优先级预取，不挡进游戏。
 * 车模要等剧情把车给到手里，并且人在黄山步道上，才挂进场景。
 */
export default function IdleDeferredLoad() {
  const [tier, setTier] = useState(0);
  const [owned, setOwned] = useState(hasSu7);
  const [curMapId, setCurMapId] = useState(getMapId);
  const started = useRef(false);

  useEffect(() => subscribeMap((id) => setCurMapId(id)), []);

  useFrame(() => {
    const next = hasSu7();
    setOwned((prev) => (prev === next ? prev : next));
  });

  useEffect(() => {
    let cancelled = false;

    const start = () => {
      if (cancelled || started.current) return;
      started.current = true;
      void (async () => {
        await runWhenIdle(() => {}, { timeout: 180 });
        if (cancelled) return;
        setTier(1);
        await runWhenIdle(() => {}, { timeout: 420 });
        if (cancelled) return;
        setTier(2);
      })();
    };

    const st = getGameLoadingState();
    if (st.phase === 'hidden' || st.phase === 'enter') start();

    const unsub = subscribeGameLoading(() => {
      const s = getGameLoadingState();
      if (s.phase === 'enter' || s.phase === 'hidden') start();
    });

    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  useEffect(() => {
    if (tier < 1) return undefined;
    let cancelled = false;
    runWhenIdle(() => {
      if (!cancelled) prefetchSu7();
    }, { timeout: 4000 });
    return () => {
      cancelled = true;
    };
  }, [tier]);

  if (tier < 1) return null;

  return (
    <>
      <Suspense fallback={null}>
        <GameEnvironment />
      </Suspense>
      {owned && ((curMapId === 'huangshan' && tier >= 2) || (curMapId === 'ch8-steps' && tier >= 1)) && (
        <Suspense fallback={null}>
          <Su7Block />
        </Suspense>
      )}
    </>
  );
}
