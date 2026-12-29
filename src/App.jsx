import { OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { Suspense, lazy, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import ControlPanel from './lib/components/ControlPanel';
import { urlParam } from './lib/hooks/useUrlParams';
// 二期暂时停用低多边形参考照片；恢复时把本文件里带「参考照片停用」的注释一起放开
// import { REFERENCE_PHOTO } from './config/assets';
import { GAME_TITLE } from './config/lore';
import { DEFAULT_MODE, MODES, resolveLowPolyHero } from './config/modes';
import { resolveRigWeapon, rigWeaponSlot, RIG_PREVIEW_WEAPONS } from './config/rigPreviewWeapons';
import { beginGameLoad, noteGameLoadStage, resetGameLoad } from './scenes/game/stores/gameLoadingStore';
import HomeScreen from './scenes/home/HomeScreen';
import { isGamePerfMobile, setGamePerfMobile } from './scenes/game/config/perf';
import { applyGpuAccelDomClass, buildCanvasGlOptions } from './scenes/game/lib/gpuAccel';
import { useGameMobile } from './lib/hooks/useGameMobile';
import { useMobileInputGuard } from './lib/hooks/useMobileInputGuard';
import { usePageBox } from './lib/hooks/usePageBox';
import { computeMobileViewLayout, isPortraitViewport, mobileCanvasKey } from './scenes/game/mobile/mobileViewLayout';
import './App.css';
import './scenes/game/ui/gameUi.css';
import './scenes/game/ui/heroHud.css';

const GameCanvasInner = lazy(() => import('./scenes/game/GameCanvasInner'));
const GameModeUi = lazy(() => import('./scenes/game/GameModeUi'));
const LowPolyScene = lazy(() => import('./scenes/lowpoly/LowPolyScene'));
const MobileGameFrame = lazy(() => import('./scenes/game/mobile/MobileGameFrame'));
const MonsterGallery = lazy(() => import('./scenes/game/monsters/MonsterGallery'));
const ItemGallery = lazy(() => import('./scenes/game/equipment/ItemGallery'));
const MobileRotateFab = lazy(() => import('./scenes/game/mobile/MobileRotateFab'));
const MobileViewRotator = lazy(() => import('./scenes/game/mobile/MobileViewRotator'));
const lowPolyHero = resolveLowPolyHero(urlParam.string('hero'));

/** 渲染当前模式的场景（画布配置来自 MODES） */
function ModeCanvas({ mode, autoRotate, controlsRef, canvasKey = 'normal', mobileLayoutSync = false, rigAction, rigWeapon }) {
  const cfg = MODES[mode];
  const isGame = mode === 'game';
  const [perf, setPerf] = useState(null);

  useLayoutEffect(() => {
    if (!isGame) {
      setPerf(null);
      return;
    }
    import('./scenes/game/config/perf').then((m) => setPerf(m.getGamePerf()));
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
    <Canvas
      key={isGame ? `${mode}-${canvasKey}` : mode}
      shadows={isGame ? 'soft' : mode === 'lowpoly'}
      dpr={isGame && perf ? perf.dpr : isGame ? [1, 1.5] : [1, 2]}
      camera={cfg.camera}
      gl={glOptions}
      resize={{ scroll: false, debounce: { scroll: 0, resize: 0 } }}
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
  );
}

const RIG_ACTIONS = {
  idle: '站立', walk: '走路', jog: '小跑', run: '奔跑', runarmed: '持械奔跑', jump: '跳跃',
  look: '转头点头', hands: '手指开合', control: '键盘移动',
};
const RIG_COMBAT_ACTIONS = {
  straight: '直拳', hook: '摆拳', kick: '前踢', swordhold: '双手持剑', swordslash: '跨步斜斩',
  seal: '单手推诀', mountain: '双手引山',
};
const RIG_WEAPON_OPTIONS = [
  { value: '', label: '随动作默认' },
  ...Object.entries(RIG_PREVIEW_WEAPONS).map(([value, label]) => ({ value, label })),
];

export default function App() {
  const controlsRef = useRef();
  const initialMode = MODES[urlParam.string('mode')] ? urlParam.string('mode') : DEFAULT_MODE;
  const [mode, setMode] = useState(initialMode);
  const [playing, setPlaying] = useState(() => initialMode === 'game' && (urlParam.bool('drill') || urlParam.bool('story')));
  // 参考照片停用
  // const [showRef, setShowRef] = useState(urlParam.bool('ref', true));
  const [autoRotate, setAutoRotate] = useState(urlParam.bool('auto', mode === 'lowpoly'));
  const [rigAction, setRigAction] = useState(() => {
    const action = urlParam.string('action');
    return Object.hasOwn(RIG_ACTIONS, action) || Object.hasOwn(RIG_COMBAT_ACTIONS, action) ? action : 'idle';
  });
  const [rigWeapon, setRigWeapon] = useState(() => resolveRigWeapon(urlParam.string('weapon')));
  // 参考照片停用
  // const [overlay, setOverlay] = useState(urlParam.number('overlay', 0));
  const gameMobile = useGameMobile();
  const [viewRotation, setViewRotation] = useState(() =>
    initialMode === 'game' && gameMobile.active && isPortraitViewport() ? 90 : 0,
  );
  const pageRef = useRef(null);

  const cfg = MODES[mode];
  const isGame = mode === 'game';
  const isLowPoly = mode === 'lowpoly';
  const rigPreview = isLowPoly && lowPolyHero === 'rig';
  const mobileGame = isGame && gameMobile.active;
  if (isGamePerfMobile() !== mobileGame) setGamePerfMobile(mobileGame);
  const pageBox = usePageBox(pageRef, mobileGame);
  const portrait = mobileGame && pageBox.vh > pageBox.vw;
  const mobileViewLayout = mobileGame ? computeMobileViewLayout(viewRotation, pageBox) : null;
  const canvasKey = mobileCanvasKey(viewRotation, mobileGame);
  useMobileInputGuard(mobileGame);

  useLayoutEffect(() => {
    setGamePerfMobile(mobileGame);
  }, [mobileGame]);

  // 只在横竖屏切换时自动摆正：竖屏转 90°，转回横屏归零；其间手动旋转不受影响
  useLayoutEffect(() => {
    if (!mobileGame) return;
    setViewRotation(portrait ? 90 : 0);
  }, [mobileGame, portrait]);

  useEffect(() => {
    document.title = GAME_TITLE;
  }, []);

  useEffect(() => {
    if (!isGame) setPlaying(false);
  }, [isGame]);

  const enterNew = () => {
    void import('./scenes/game/stores/gameSession').then(({ resetGameSession }) => (
      import('./scenes/game/stores/boot').then(({ armNewGame }) => {
        armNewGame();
        resetGameSession();
        setPlaying(true);
      })
    ));
  };

  const enterLoad = (index, map) => {
    void import('./scenes/game/stores/gameSession').then(({ resetGameSession }) => (
      import('./scenes/game/stores/boot').then(({ armLoad }) => {
        resetGameSession();
        armLoad(index, map);
        setPlaying(true);
      })
    ));
  };

  useEffect(() => {
    if (isGame && playing) {
      applyGpuAccelDomClass();
      beginGameLoad();
      // 场景模块到齐后再拉车，避免和首屏脚本抢连接
      void import('./scenes/game/GameCanvasInner').then(() => {
        noteGameLoadStage('chunk');
      });
      void import('./scenes/game/GameModeUi');
      // 一局只在离开游戏模式时结束；旋转 / 布局切换导致的 Canvas remount 不算
      return () => {
        void import('./scenes/game/stores/gameSession').then((m) => m.resetGameSession());
      };
    }
    document.documentElement.classList.remove('gpu-accel', 'gpu-software');
    resetGameLoad();
  }, [isGame, playing]);

  const panelItems = [
    {
      type: 'group',
      items: Object.entries(MODES).map(([key, m]) => ({
        type: 'button',
        label: m.label,
        active: key === mode,
        onClick: () => setMode(key),
      })),
    },
    ...(rigPreview ? [RIG_ACTIONS, RIG_COMBAT_ACTIONS].map((actions) => ({
      type: 'group',
      items: Object.entries(actions).map(([key, label]) => ({
        type: 'button',
        label,
        active: key === rigAction,
        onClick: () => setRigAction(key),
      })),
    })) : []),
    {
      type: 'select',
      label: '预览武器',
      options: RIG_WEAPON_OPTIONS,
      value: rigWeapon,
      onChange: (id) => {
        setRigWeapon(id);
        if (id && !rigWeaponSlot(rigAction)) setRigAction('swordhold');
      },
      hidden: !rigPreview,
    },
    // 参考照片停用
    // {
    //   type: 'slider',
    //   label: '叠加参考图',
    //   min: 0,
    //   max: 1,
    //   step: 0.05,
    //   value: overlay,
    //   onChange: setOverlay,
    //   hidden: !isLowPoly,
    // },
    // {
    //   type: 'button',
    //   label: showRef ? '隐藏对照图' : '显示对照图',
    //   onClick: () => setShowRef((v) => !v),
    //   hidden: !isLowPoly,
    // },
    {
      type: 'button',
      label: autoRotate ? '停止旋转' : '自动旋转',
      onClick: () => setAutoRotate((v) => !v),
      hidden: !isLowPoly,
    },
    {
      type: 'button',
      label: '重置视角',
      onClick: () => controlsRef.current?.reset(),
      hidden: !isLowPoly,
    },
  ];

  const gameUi = isGame && (
    <Suspense fallback={null}>
      <GameModeUi mobileActive={mobileGame} />
    </Suspense>
  );

  const body = (
    <>
      {/* 参考照片停用
      {showRef && isLowPoly && (
        <div className="frame ref">
          <img src={REFERENCE_PHOTO.url} alt="参考照片" />
          <span className="tag">参考照片</span>
        </div>
      )}
      */}

      <div className={`frame${isGame ? ' wide' : ''}${mobileGame ? ' mobile-frame' : ''}`}>
        {mobileGame ? (
          <Suspense fallback={null}>
            <MobileGameFrame enabled>
              <ModeCanvas
                mode={mode}
                autoRotate={autoRotate}
                controlsRef={controlsRef}
                canvasKey={canvasKey}
                mobileLayoutSync
              />
              {gameUi}
            </MobileGameFrame>
          </Suspense>
        ) : (
          <>
            <ModeCanvas mode={mode} autoRotate={autoRotate} controlsRef={controlsRef} rigAction={rigAction} rigWeapon={rigWeapon} />
            {gameUi}
          </>
        )}

        {/* 参考照片停用
        {isLowPoly && (
          <img
            className="overlay"
            src={REFERENCE_PHOTO.url}
            alt=""
            style={{ opacity: overlay }}
            draggable={false}
          />
        )}
        */}
        {!isGame && <span className="tag">{cfg.tag}</span>}

        {!isGame && (
          <>
            <ControlPanel items={panelItems} keyboardFocus={!isGame} className={rigPreview ? 'panel rig-panel' : 'panel'} />
            <div className="hint">
              {rigPreview && rigAction === 'control' ? 'WASD / 方向键移动 · Shift 小跑 · 空格跳跃' : cfg.hint}
            </div>
          </>
        )}
      </div>
    </>
  );

  if (urlParam.bool('monsters')) {
    return (
      <Suspense fallback={null}>
        <MonsterGallery />
      </Suspense>
    );
  }
  if (urlParam.bool('items')) {
    return (
      <Suspense fallback={null}>
        <ItemGallery />
      </Suspense>
    );
  }

  if (isGame && !playing) {
    return (
      <div className="page">
        <HomeScreen onNew={enterNew} onLoad={enterLoad} />
      </div>
    );
  }

  return (
    <div ref={pageRef} className={`page${urlParam.string('ui') === '0' ? ' noui' : ''}${mobileGame ? ' mobile-game' : ''}`}>
      {mobileGame ? (
        <Suspense fallback={null}>
          <MobileViewRotator enabled layout={mobileViewLayout}>
            <MobileRotateFab onRotate={() => setViewRotation((d) => (d + 90) % 360)} />
            {body}
          </MobileViewRotator>
        </Suspense>
      ) : (
        body
      )}
    </div>
  );
}
