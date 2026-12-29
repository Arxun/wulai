import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { prefetchSu7 } from '../../lib/prefetchSu7';
import { runWhenIdle } from './lib/runWhenIdle';
import { getMapId, subscribeMap } from './maps/registry';
import { hasSu7, subscribeRide } from './story/ride';
import { SU7_CORNER } from './maps/huangshan/layout';
import { chapter } from './story/chapter1';
import { placeSu7At } from './vehicles/runtime';
import { getGameLoadingState, subscribeGameLoading } from './stores/gameLoadingStore';

const GameEnvironment = lazy(() => import('./GameEnvironment'));
const Su7Block = lazy(() => import('./vehicles/su7/Su7Deferred'));

/**
 * 进图后在 idle 里挂上环境光，并提前把 SU7 模型/AO/组件暖进 loader 缓存（不挂画布、不占显存）。
 * 黄山步道上常驻同一辆真车：未做支线时静静停在林谷角落（SU7_CORNER），做完支线 grantSu7 后原地直接可开；
 * ch8-steps 仍保持发奖后挂载。挂载状态由 Su7Car 自身维护（isSu7PlacementMounted）。
 */
export default function IdleDeferredLoad() {
  const [tier, setTier] = useState(0);
  const [owned, setOwned] = useState(hasSu7);
  const [curMapId, setCurMapId] = useState(getMapId);
  const started = useRef(false);

  useEffect(() => subscribeMap((id) => setCurMapId(id)), []);
  useEffect(() => subscribeRide(() => setOwned(hasSu7())), []);

  useEffect(() => {
    let cancelled = false;

    const start = () => {
      if (cancelled || started.current) return;
      started.current = true;
      // 进图阶段一开始就暖 SU7（走 loader 缓存，不在首帧抢主线程；远早于玩家走到角落或触发发奖）
      void runWhenIdle(() => prefetchSu7(), { timeout: 500 });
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

  // 未领走支线车前，让黄山上的车落在林谷角落而非出生台车位（parkVehicleOnMap 进图会摆车位，本 effect 在其后覆盖为角落）
  useEffect(() => {
    if (curMapId !== 'huangshan' || owned || chapter.picked?.[SU7_CORNER.flag]) return;
    placeSu7At(SU7_CORNER.x, SU7_CORNER.z, SU7_CORNER.yaw);
  }, [curMapId, owned, tier]);

  const showCar = (curMapId === 'huangshan' && tier >= 1) || (owned && curMapId === 'ch8-steps' && tier >= 1);

  return (
    <>
      {tier >= 1 && (
        <Suspense fallback={null}>
          <GameEnvironment />
        </Suspense>
      )}
      {showCar && (
        <Suspense fallback={null}>
          <Su7Block />
        </Suspense>
      )}
    </>
  );
}
