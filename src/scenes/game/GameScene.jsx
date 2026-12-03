import { useFrame } from '@react-three/fiber';
import { memo, useEffect, useRef, useState } from 'react';
import SkyDome from '../../lib/components/SkyDome';
import { getGamePerf } from './config/perf';
import IdleDeferredLoad from './IdleDeferredLoad';
import FloatTexts from './FloatTexts';
import Loot from './Loot';
import BloodStain from './fx/BloodStain';
import SkidMarks from './SkidMarks';
import SpeedLines from './SpeedLines';
import { Player } from './hero';
import { enterMap, getMapId, loadedMap, subscribeMap, takePlaceRequest } from './maps/registry';
import { resolveLand } from './maps/place';
import { parkVehicleOnMap } from './vehicles/runtime';
import { WulaiCrater } from './skills/fx';
import { Monsters } from './monsters';
import GameDiagnostics from './GameDiagnostics';
import SkillFxWarmup from './SkillFxWarmup';
import PerfProbe from './debug/PerfProbe';
import { FxLightPool } from './fx/FxLight';
import StoryFx from './fx/StoryFx';
import { clearStoryFx } from './fx/storyFxStore';
import Hotspots from './story/Hotspots';
import { peekPlayerState } from './stores/gameSession';
import { markGameLoadCriticalReady } from './stores/gameLoadingStore';

/** 主场景真正画出一帧再关进图遮罩（挂上组件时画面还是空的） */
function ReportFirstFrame() {
  const sent = useRef(false);
  useFrame(() => {
    if (sent.current) return;
    sent.current = true;
    markGameLoadCriticalReady();
  });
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
  s.yaw = face;
  s.camYaw = face;
  s.camPitch = map.SPAWN_PITCH ?? 0.3;
  s.camDist = map.SPAWN_DIST ?? 5.2;
  s.vel?.set(0, 0, 0);
  s.knock?.set(0, 0, 0);
  s.vy = 0;
  s.air = false;
}

const PERF_PARAM = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('perf') : null;

function GameSceneInner() {
  const lightRef = useRef();
  const skidRef = useRef();
  const lineRef = useRef();
  const [mapId, setMapId] = useState('');
  const perf = getGamePerf();
  const sm = perf.shadowMapSize;
  const shadowRadius = perf.shadowRadius;

  useEffect(() => {
    const unsub = subscribeMap((id) => {
      placeIfAsked();
      parkVehicleOnMap();
      clearStoryFx();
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
        <Terrain />
        {Scatter ? <Scatter /> : null}
        <Monsters mapId={mapId} />
        <Hotspots />
      </group>
      <WulaiCrater />
      <StoryFx />
      <Player lightRef={lightRef} skidRef={skidRef} lineRef={lineRef} />
      <IdleDeferredLoad />
      <Loot />
      <FloatTexts />
      <SkidMarks ref={skidRef} />
      <BloodStain />
      <SpeedLines ref={lineRef} />
    </>
  );
}

export default memo(GameSceneInner);
