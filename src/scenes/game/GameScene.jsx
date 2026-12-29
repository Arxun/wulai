import { useFrame } from '@react-three/fiber';
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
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
import SightCutout from './hero/SightCutoutLayer';
import BackstepFx from './fx/BackstepFx';
import { enterMap, getMapId, loadedMap, subscribeMap, takePlaceRequest } from './maps/registry';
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
import { noteLoadedPlace, startInn } from './story/chapter1';

/** 主场景真正画出一帧再关进图遮罩（挂上组件时画面还是空的）。镜头还没落到跟随位时继续盖着。 */
function ReportFirstFrame() {
  const sent = useRef(false);
  useFrame(() => {
    if (sent.current) return;
    const player = peekPlayerState();
    if (!player || player.camSnap) return;
    sent.current = true;
    markGameLoadCriticalReady();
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

/** 「血狱·葬门」放进背包供查看与手动换装：只补齐 owned，绝不自动装备/替换玩家当前武器（用户拍板 2026-12-29）。 */
function ZangmenBagDrop() {
  useEffect(() => {
    combat.owned.zangmen = true;
  }, []);
  return null;
}

function GameSceneInner() {
  const lightRef = useRef();
  const skidRef = useRef();
  const lineRef = useRef();
  const sceneryRef = useRef();
  const [mapId, setMapId] = useState('');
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
      setMapId(id);
    });
    enterMap(getMapId());
    return unsub;
  }, []);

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
      <ReportFirstFrame />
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
        <group ref={sceneryRef}>
          <Terrain />
          {Scatter ? <Scatter /> : null}
        </group>
        <Monsters mapId={mapId} />
        <Hotspots />
      </group>
      <WulaiCrater />
      <StoryFx />
      <EteruSkillFx />
      <Player lightRef={lightRef} skidRef={skidRef} lineRef={lineRef} />
      <BackstepFx />
      <SightCutout groupRef={sceneryRef} mapId={mapId} />
      <ResumeSave />
      <IdleDeferredLoad />
      <HiddenChests />
      <ZangmenPassiveFx />
      <ZangmenBagDrop />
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
