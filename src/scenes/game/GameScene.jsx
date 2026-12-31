import { subscribeQualityMode } from './config/perf';
import { useFrame } from '@react-three/fiber';
import { clearPlayerDebuffs } from './stores/combatStore';
import { memo, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import SkyDome from '../../lib/components/SkyDome';
import { getGamePerf } from './config/perf';
import IdleDeferredLoad from './IdleDeferredLoad';
import FloatTexts from './FloatTexts';
import HitSparks from './skills/fx/HitSparks';
import ImpactFx from './skills/fx/ImpactFx';
import Loot from './Loot';
import BloodStain from './fx/BloodStain';
import SkidMarks from './SkidMarks';
import SpeedLines from './SpeedLines';
import { Player } from './hero';
import PlayerDebuffVisuals from './hero/PlayerDebuffVisuals';
import SightCutout from './hero/SightCutoutLayer';
import BackstepFx from './fx/BackstepFx';
import { enterMap, getMapId, loadedMap, setMapId as setRegistryMapId, subscribeMap, takePlaceRequest } from './maps/registry';
import { resolveLand, yawFacingAway } from './maps/place';
import { isSu7AllowedMap, parkVehicleOnMap, vehicle } from './vehicles/runtime';
import { WulaiCrater } from './skills/fx';
import { Monsters } from './monsters';
import GameDiagnostics from './GameDiagnostics';
import SkillFxWarmup from './SkillFxWarmup';
import MoveHold from './debug/MoveHold';
import PerfProbe from './debug/PerfProbe';
import { FxLightPool } from './fx/FxLight';
import HiddenChests from './maps/kit/HiddenChests';
import ZangmenPassiveFx from './equipment/ZangmenPassiveFx';
import { combat } from './stores/combatStore';
import StoryFx from './fx/StoryFx';
import EteruSkillFx from './skills/eteru/EteruSkillFx';
import { clearStoryFx } from './fx/storyFxStore';
import { clearBattleSay } from './stores/battleSayStore';
import Hotspots from './story/Hotspots';
import { peekPlayerState } from './stores/gameSession';
import { bootHoldsInn, releaseInn, takeBootIndex } from './stores/boot';
import { loadSlot } from './stores/saveStore';
import { markGameLoadCriticalReady } from './stores/gameLoadingStore';
import { notifyMapFirstFrameRendered } from './stores/mapPlateStore';
import { initialBootMapId, noteLoadedPlace, startInn } from './story/chapter1';

/** 主场景真正画出一帧再关进图遮罩（挂上组件时画面还是空的）。镜头还没落到跟随位时继续盖着。 */
function ReportFirstFrame() {
  const sent = useRef(false);
  useFrame(() => {
    if (sent.current) return;
    const player = peekPlayerState();
    if (!player || player.camSnap) return;
    sent.current = true;
    markGameLoadCriticalReady();
    notifyMapFirstFrameRendered(); // 新地图首帧画完信号：通知切图过场图牌进入最短保持后平滑淡出
  });
  return null;
}

/** 首页选了某一档。人已经在画面上，再把位置和背包写回去。 */
function ResumeSave() {
  useLayoutEffect(() => {
    if (!bootHoldsInn()) return undefined;
    const index = takeBootIndex();
    let alive = true;
    (async () => {
      const res = index == null ? { ok: false } : await loadSlot(index);
      if (!alive) return;
      if (res.ok) noteLoadedPlace(res.slot.map);
      releaseInn();
      if ((res.ok ? res.slot.map : getMapId()) === 'banshan') startInn();
    })();
    return () => { alive = false; };
  }, []);
  return null;
}

function placeIfAsked() {
  const place = takePlaceRequest();
  if (!place) return;
  const map = loadedMap();
  const s = peekPlayerState();
  if (!map || !s?.pos) return;
  const gate = typeof place === 'string' ? resolveLand(getMapId(), place) : null;
  const x = gate ? gate.x : map.SPAWN[0];
  const z = gate ? gate.z : map.SPAWN[1];
  const face = gate ? gate.yaw : (map.SPAWN_YAW ?? Math.PI);
  s.pos.set(x, map.terrainHeight(x, z), z);
  s.camYaw = face;
  s.yaw = yawFacingAway(face);
  s.camPitch = map.SPAWN_PITCH ?? 0.3;
  s.camDist = map.SPAWN_DIST ?? 5.2;
  s.camSnap = true;
  s.vel?.set(0, 0, 0);
  s.knock?.set(0, 0, 0);
  s.vy = 0;
  s.air = false;
}

const PERF_PARAM = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('perf') : null;
const HOLD_PARAM = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('hold') : null;


function GameSceneInner() {
  const lightRef = useRef();
  const skidRef = useRef();
  const lineRef = useRef();
  const sceneryRef = useRef();
  const [mapId, setMapId] = useState('');
  const [qRev, setQRev] = useState(0);
  useEffect(() => subscribeQualityMode(() => setQRev((n) => n + 1)), []);
  void qRev;
  const perf = getGamePerf();
  const sm = perf.shadowMapSize;
  const shadowRadius = perf.shadowRadius;

  useEffect(() => {
    const unsub = subscribeMap((id) => {
      noteLoadedPlace(id);
      placeIfAsked();
      parkVehicleOnMap();
      if (!isSu7AllowedMap(id) && vehicle.inCar) {
        vehicle.inCar = false;
        vehicle.driveSpeed = 0;
        vehicle.near = false;
      }
      clearStoryFx();
      clearBattleSay();
      clearPlayerDebuffs();
      setMapId(id);
    });
    const bootMap = initialBootMapId();
    let alive = true;
    if (bootMap) {
      // URL 直达目标图（如观星台 story=starplate）：首帧就锁定目标图并直接加载，绝不先挂半山居白下一套模型
      setRegistryMapId(bootMap);
      enterMap(bootMap).then(() => {
        if (alive) startInn(); // 走原生入口预设补齐剧情状态/摆位（模块已加载，不会二次下载地图）
      }).catch(() => {});
    } else {
      enterMap(getMapId());
    }
    return () => { alive = false; unsub(); };
  }, []);

  // 画质切换时即时重建阴影贴图（释放旧 shadow.map 使 Three 按新 mapSize 重新分配）
  useEffect(() => {
    const l = lightRef.current;
    if (!l || !l.shadow) return;
    l.shadow.mapSize.set(sm, sm);
    if (l.shadow.map) {
      try { l.shadow.map.dispose(); } catch (_) { /* 忽略 */ }
      l.shadow.map = null;
    }
    l.shadow.needsUpdate = true;
  }, [sm]);

  const map = mapId ? loadedMap() : null;
  if (!map) return null;

  const { sky, fog } = map.MAP_ENV;
  const hemi = map.MAP_ENV.hemi || ['#e8f1f7', '#6b6552', 0.85];
  const sun = map.MAP_ENV.sun ?? 2.3;
  const sunColor = map.MAP_ENV.sunColor || '#fff4e4';
  const Terrain = map.GameTerrain;
  const Scatter = map.Scatter;

  return (
    <>
      <ReportFirstFrame key={`report-${mapId}`} />
      <GameDiagnostics />
      <SkillFxWarmup />
      {PERF_PARAM && <PerfProbe auto={PERF_PARAM === 'auto'} />}
      {HOLD_PARAM && <MoveHold />}
      <SkyDome top={sky.top} horizon={sky.horizon} bottom={sky.bottom} radius={sky.radius} />
      <fog attach="fog" args={fog} />

      <hemisphereLight args={hemi} />
      <directionalLight
        ref={lightRef}
        intensity={sun}
        color={sunColor}
        castShadow
        shadow-mapSize={[sm, sm]}
        shadow-camera-left={-14}
        shadow-camera-right={14}
        shadow-camera-top={14}
        shadow-camera-bottom={-14}
        shadow-camera-near={1}
        shadow-camera-far={60}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-radius={shadowRadius}
      />
      <directionalLight position={[40, 20, -30]} intensity={0.35} color="#dce8f2" />
      <FxLightPool />

      <group key={mapId}>
        {/* 细粒度局部 Suspense：地形/植被/怪群/热点各自异步提交互不拖累，杜绝任一摆件加载挂起触发整棵 GameScene 卸载重挂与地形 useMemo 重算 */}
        <group ref={sceneryRef}>
          <Suspense fallback={null}>
            <Terrain />
          </Suspense>
          <Suspense fallback={null}>
            {Scatter ? <Scatter /> : null}
          </Suspense>
        </group>
        <Suspense fallback={null}>
          <Monsters mapId={mapId} />
        </Suspense>
        <Suspense fallback={null}>
          <Hotspots />
        </Suspense>
      </group>
      <WulaiCrater />
      <StoryFx />
      <EteruSkillFx />
      <Suspense fallback={null}>
        <Player lightRef={lightRef} skidRef={skidRef} lineRef={lineRef} />
      </Suspense>
      <PlayerDebuffVisuals />
      <BackstepFx />
      <SightCutout groupRef={sceneryRef} mapId={mapId} />
      <ResumeSave />
      <IdleDeferredLoad />
      <HiddenChests />
      <ZangmenPassiveFx />
      <Loot />
      <FloatTexts />
      <HitSparks />
      <ImpactFx />
      <SkidMarks ref={skidRef} />
      <BloodStain />
      <SpeedLines ref={lineRef} />
    </>
  );
}

export default memo(GameSceneInner);
