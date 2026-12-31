import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { prefetchSu7 } from '../../lib/prefetchSu7';
import { runWhenIdle } from './lib/runWhenIdle';
import { getMapId, subscribeMap } from './maps/registry';
import { hasSu7, subscribeRide } from './story/ride';
import { SU7_CORNER } from './maps/huangshan/layout';
import { chapter } from './story/chapter1';
import { placeSu7At, isSu7AllowedMap } from './vehicles/runtime';

const GameEnvironment = lazy(() => import('./GameEnvironment'));
const Su7Block = lazy(() => import('./vehicles/su7/Su7Deferred'));

/**
 * 进图后在 idle 里挂上环境光，并提前把 SU7 模型/AO/组件暖进 loader 缓存（不挂画布、不占显存）。
 * 黄山步道上常驻同一辆真车：未做支线时静静停在林谷角落（SU7_CORNER），做完支线 grantSu7 后原地直接可开；
 * ch8-steps 仍保持发奖后挂载。挂载状态由 Su7Car 自身维护（isSu7PlacementMounted）。
 */
export default function IdleDeferredLoad() {
  const [owned, setOwned] = useState(hasSu7);
  const [curMapId, setCurMapId] = useState(getMapId);
  const [tier, setTier] = useState(() => (hasSu7() && isSu7AllowedMap(getMapId()) ? 1 : 0));
  const started = useRef(false);

  useEffect(() => subscribeMap((id) => setCurMapId(id)), []);
  useEffect(() => subscribeRide(() => setOwned(hasSu7())), []);

  // 只在真正会出现 SU7 的地图（黄山步道、领车后的旧门阶）才预取车模与组件，
  // 且推迟约 2.2s 让当前图的立牌、主角、地形模型优先下完，绝不在每张图开局都抢跑 SU7 抢带宽。
  const allowHere = isSu7AllowedMap(curMapId);
  const needCar = curMapId === 'huangshan' || (owned && allowHere);
  useEffect(() => {
    if (!needCar) return undefined;
    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      try { prefetchSu7(); } catch (_) { /* 预取失败不阻断 */ }
      void (async () => {
        await runWhenIdle(() => {}, { timeout: 400 });
        if (cancelled || started.current) return;
        started.current = true;
        setTier(1);
        await runWhenIdle(() => {}, { timeout: 600 });
        if (cancelled) return;
        setTier(2);
      })();
    }, 2200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [needCar, curMapId]);

  // 未领走支线车前，让黄山上的车落在林谷角落而非出生台车位（parkVehicleOnMap 进图会摆车位，本 effect 在其后覆盖为角落）
  useEffect(() => {
    if (curMapId !== 'huangshan' || owned || chapter.picked?.[SU7_CORNER.flag]) return;
    placeSu7At(SU7_CORNER.x, SU7_CORNER.z, SU7_CORNER.yaw);
  }, [curMapId, owned, tier]);

  // 已领车玩家在任意允许停车的地图都立即挂车（tier>=1），方便随时召唤或上车；不再局限于黄山/旧门阶
  useEffect(() => {
    if (needCar) setTier((t) => Math.max(t, 1));
  }, [needCar, owned, curMapId]);
  const showCar = (curMapId === 'huangshan' || (owned && allowHere)) && tier >= 1;
  const [envReady, setEnvReady] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setEnvReady(true), needCar ? 2200 : 1400);
    return () => clearTimeout(t);
  }, [needCar]);
  const showEnv = envReady;

  return (
    <>
      {showEnv && (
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
