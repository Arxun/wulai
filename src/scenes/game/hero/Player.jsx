import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useRef } from 'react';
import * as THREE from 'three';
import {
  RUN_SPEED,
  WALK_SPEED,
  ZERO_POSE,
  blendPose,
  deathPose,
  gaitParams,
  gaitPose,
  jumpPose,
} from '../../../lib/animation/gait';
import { moveAxis, useKeyboard } from '../../../lib/hooks/useKeyboard';
import { normalizeKeyCode } from '../skills/keybinds';
import { hasSu7 } from '../story/ride';
import { advanceTalk, closeTalk, story } from '../story/storyStore';
import { canUseWulai, interact, notePlayerDown, spots } from '../story/chapter1';
import { physicalUnlockStatus } from '../skills/skillUnlocks';
import { HOTSPOT_REACH } from '../story/hotspotPick';
import { backstepState, cancelBackstepMotion, computeBackstepDir, tickBackstep, tryStartBackstep } from '../stores/dodgeStore';
import { mobileLayout } from '../mobile/mobileLayoutStore';
import { mobileView } from '../mobile/mobileViewStore';
import { pointerDeltaForView } from '../mobile/viewRotationCoords';
import RiggedXiaowu from './RiggedXiaowu';
import { cameraSegmentSafeT } from './cameraBlockers';
import { ULT_SKILL_NAME } from '../../../config/lore';
import { activeMap, getMapId } from '../maps/registry';
import { yawFacingAway } from '../maps/place';
import {
  cameraObstacles,
  mapBorder,
  mapHalf,
  mapSpawn,
  resolveDriveBlockers,
  resolvePlayerObstacles,
  terrainHeight,
  terrainNormal,
} from '../maps/ground';
import { getMonsterPack } from '../monsters/pack';
import { pickMonsterOnRay } from '../monsters/pick';
import NitroFlame from '../NitroFlame';
import {
  moveOf,
  movePose,
  moveProgress,
  tickMoves,
  tryLightAttack,
  trySkill,
  tryWhirl,
  tryWulai,
} from '../skills';
import AttackFx from '../skills/fx/AttackFx';
import HeavySkillFx from '../skills/fx/HeavySkillFx';
import WhirlFx from '../skills/fx/WhirlFx';
import WulaiUlt from '../skills/fx/WulaiUlt';
import { isCh9BossFightActiveFlag } from '../story/ch9BossBridge';
import {
  BOOST_MULT,
  BOOST_TIME,
  DRIFT_MIN_SPEED,
  DRIFT_SLIP,
  NITRO_COST,
  NITRO_MAX,
  drift,
  tryActivateNitro,
} from '../stores/driftStore';
import {
  HEAVY_MP,
  HEAVY_TIME,
  WHIRL_CD,
  WHIRL_MP,
  WULAI_CD,
  WULAI_MP,
  combat,
  consumePlayerHitstop,
  DEATH_RESPAWN_SEC,
  fx,
  healTo,
  liveStats,
  mpRegenRate,
  tickBuffs,
  tryPickup,
  usePotion,
  world, playerSpeedMult } from '../stores/combatStore';
import { guardFrame } from '../debug/reportError';
import { getPlayerState } from '../stores/gameSession';
import { surfaceHeight } from '../vehicles/carGround';
import {
  applyCarGroundFit,
  CAR_SIT_POSE,
  START_IN_SU7,
  activeVehicleSpeedMult,
  enterSu7,
  exitSu7,
  syncCarFromPlayer,
  summonVehicleForPlayer,
  toggleSu7Entry,
  updateCarProximity,
  vehicle, isSu7PlacementMounted } from '../vehicles/runtime';

/**
 * 主角「小武」：键盘走跑 + 漂移攒氮气 + 第三人称跟随相机。
 *
 * 操作：
 *  - WASD / 方向键按相机朝向移动，**长按就会越跑越快**（不需要加速键）；
 *  - 跑起来之后按住 Shift，点一下左右 → 漂移（方向锁住，只按 Shift 也能一直绕圈），
 *    留下鞋底摩擦印子，攒够距离得一瓶氮气；
 *  - Ctrl 放氮气：3 秒内速度 ×3，喷火 + 速度线（步行 / 开车 SU7 均可）。放的时候不能叠加。
 *  - 空格跳跃：点按小跳，长按最多 2 秒蓄力，松手跳；蓄满最高是身高的 5 倍。
 *    跑起来再跳会带着水平速度，所以跳得更远。
 *  - 连按 J：刺 → 劈 → 砍 → 旋；空中 J 下砸 ×1.5；E 回旋斩（可移动）；K 崩击；R 大招「武来」。
 *    Q 喝背包里选好的血药；蓝量自动回复。招式表在 lib/animation/combatMoves.js。
 *    换武器、选 Q 键用药都在背包里（点左上角头像，见 SystemMenu.jsx），没有数字键快捷。
 *
 * 几个关键点：
 *  - 步态相位按**走过的距离**累加（见 lib/animation/gait.js），所以脚不会在地上打滑；
 *  - 姿态写进 poseRef 这个可变对象，Person 在自己的 useFrame 里读它改关节旋转，
 *    整个过程没有 setState，不会每帧触发 React 重渲染；
 *  - 漂移 / 氮气的数值写进 driftStore 单例，右上角 HUD 定时去读；
 *  - 主光挂在玩家身上（跟着走），阴影贴图才能一直罩住人物附近，不然要么糊要么没影子。
 */

const UP = new THREE.Vector3(0, 1, 0);
const { clamp, lerp, smoothstep } = THREE.MathUtils;

/** 每隔这么远盖一个鞋印（印子本身比这个长，所以会连成一条） */
const SKID_STEP = 0.26;
/** 开车漂移：左右轮距一半、胎痕间距 */
const CAR_SKID_STEP = 0.34;
const CAR_TRACK_HALF = 0.92;
/** 漂移时的打舵速度（弧度/秒）。它和下面的抓地力一起决定侧滑角：slip ≈ 打舵 / 抓地 */
const DRIFT_TURN = 2.3;
const DRIFT_GRIP = 2.8;
/** 步频上限（周期/秒）：氮气那三秒速度远超腿能迈的范围，不封顶腿会变成一团糊影 */
const MAX_CADENCE = 3.4;
/** 人物身高（米）。蓄满跳 = 5 倍身高 */
const PERSON_H = 1.78;
const JUMP_CHARGE_TIME = 2;
/** 武来：镜头拉远倍率（相对进招前距离），便于框住 8 倍金身法相 */
const WULAI_CAM_ZOOM = 2.65;
const WULAI_CAM_DIST_MAX = 26;
const WULAI_CAM_FOV_EXTRA = 14;
/** Eteru 5 号陨石：镜头拉远倍率（相对当前距离），便于框住超大范围陨石坑 */
const ETERU_CAM_ZOOM = 3.2;
const ETERU_CAM_DIST_MAX = 36;
const ETERU_CAM_FOV_EXTRA = 12;

/** @param {number} sec 武来时间轴 0~3s */
function wulaiCamPull(sec) {
  if (sec < 0.85) return smoothstep(sec, 0.2, 0.85) * 0.22;
  if (sec < 1.35) return 0.22 + smoothstep(sec, 0.85, 1.35) * 0.78;
  if (sec < 2.45) return 1;
  return 1 - smoothstep(sec, 2.45, 3);
}

const JUMP_H_MIN = 1.15;
const JUMP_H_MAX = PERSON_H * 5;
const JUMP_GRAVITY = 26;
const JUMP_LAND = 0.22;

/** 带环绕处理的角度插值（避免从 +179° 转到 -179° 时绕一大圈） */
function approachAngle(cur, target, t) {
  let d = target - cur;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return cur + d * t;
}

/** 把角度差折到 -π~π */
function wrapAngle(d) {
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export default function Player({ lightRef, skidRef, lineRef }) {
  const keys = useKeyboard(
    (code) => {
      if (world.paused) return;
      if (story.talkId) {
        // 对话统一鼠标点击或 F 推进（回车保留翻页备选）；空格绝不再翻页，回归纯跳跃
        if (code === 'KeyF' || code === 'Enter') advanceTalk();
        if (code === 'Escape') closeTalk();
        return;
      }
      if (code === 'KeyL') {
        // 后撤步（瞬移闪避）：地面发动、可取消普攻后摇、带短暂无敌帧，向移动方向闪/无输入向后撤
        if (vehicle.inCar || combat.dead || world.lock || world.cast || s.air) return;
        const ax = moveAxis(keys.current);
        const iyIn = ax.y, ixIn = ax.x;
        const fwdX = -Math.sin(s.camYaw), fwdZ = -Math.cos(s.camYaw);
        const rightX = -fwdZ, rightZ = fwdX;
        const mx = fwdX * iyIn + rightX * ixIn;
        const mz = fwdZ * iyIn + rightZ * ixIn;
        const dir = computeBackstepDir(mx, mz, s.yaw);
        if (!tryStartBackstep(dir.x, dir.z)) return;
        world.move = ''; world.swing = 0; world.heavy = 0; world.striking = false; world.queued = false;
        s.lunged = false; s.charging = false; s.charge = 0; s.wantJump = false; s.steer = 0;
        s.knock.set(0, 0, 0);
        return;
      }
      if (code === 'ControlLeft' || code === 'ControlRight') {
        if (!combat.dead) tryActivateNitro();
        return;
      }
      // 统一交互键 F（回车同效）：车上先下车；否则优先附近热点（对话/开箱子/门牌/拾取），其次车旁上车；都不满足不乱弹提示
      if (code === 'KeyF' || code === 'Enter') {
        if (vehicle.inCar) {
          toggleSu7Entry(world.x, world.z, s);
          return;
        }
        if (story.promptId && !world.lock && !world.cast) {
          interact(story.promptId);
          return;
        }
        if (vehicle.near && hasSu7()) toggleSu7Entry(world.x, world.z, s);
        return;
      }
      if (code === 'KeyV') {
        summonVehicleForPlayer(world.x, world.z, world.yaw);
        return;
      }
      if (world.lock || vehicle.inCar || world.cast) return;
      // 空格回归纯跳跃（不再交互、不翻对话、不开箱子）：落地按住蓄力、松开起跳
      if (code === 'Space' && !s.air) {
        s.charging = true;
        s.charge = 0;
        return;
      }
      if (combat.dead) return;
      if (code === 'KeyQ') {
        usePotion();
        return;
      }
      if (code === 'KeyE') {
        const wu = physicalUnlockStatus('whirl');
        if (!wu.ok) {
          combat.toast = wu.hint;
          combat.toastAge = 2.6;
          return;
        }
        if (combat.whirlCd > 0) {
          combat.toast = `回旋斩冷却中 · ${Math.ceil(combat.whirlCd)}s`;
          combat.toastAge = 1.2;
          return;
        }
        if (combat.mp < WHIRL_MP) {
          combat.toast = `蓝不够 · 回旋斩需要 ${WHIRL_MP}`;
          combat.toastAge = 1.4;
          return;
        }
        if (tryWhirl(world)) {
          combat.mp -= WHIRL_MP;
          combat.whirlCd = WHIRL_CD;
        }
        return;
      }
      if (code === 'KeyJ') {
        tryLightAttack(world, { air: s.air });
        return;
      }
      if (code === 'KeyK') {
        const wu = physicalUnlockStatus('heavy');
        if (!wu.ok) {
          combat.toast = wu.hint;
          combat.toastAge = 2.6;
          return;
        }
        if (combat.mp < HEAVY_MP) return;
        if (trySkill(world)) combat.mp -= HEAVY_MP;
        return;
      }
      if (code === 'KeyR') {
        if (!canUseWulai()) {
          combat.toast = '这一招还没学会';
          combat.toastAge = 1.4;
          return;
        }
        if (combat.wulaiCd > 0) {
          combat.toast = `${ULT_SKILL_NAME}冷却中 · ${Math.ceil(combat.wulaiCd)}s`;
          combat.toastAge = 1.2;
          return;
        }
        if (combat.mp < WULAI_MP) {
          combat.toast = `蓝不够 · ${ULT_SKILL_NAME}需要 ${WULAI_MP}`;
          combat.toastAge = 1.6;
          return;
        }
        if (tryWulai(world)) {
          combat.mp -= WULAI_MP;
          combat.wulaiCd = WULAI_CD;
          fx.skill = 0.2;
          fx.shake = Math.max(fx.shake, 0.2);
        }
      }
    },
    (code) => {
      if (world.paused || story.talkId) return;
      if (code === 'Space' && !world.lock) s.wantJump = true;
    },
  );
  const group = useRef();
  const fxWrap = useRef();
  const poseRef = useRef(ZERO_POSE);
  const flameRef = useRef(drift);
  const { camera, gl } = useThree();

  vehicle.poseRef = poseRef;

  const s = getPlayerState(() => {
    const init = {
    pos: (() => {
      const spawn = mapSpawn();
      return new THREE.Vector3(spawn[0], terrainHeight(spawn[0], spawn[1]), spawn[1]);
    })(),
    vel: new THREE.Vector3(),
    yaw: yawFacingAway(activeMap().SPAWN_YAW ?? Math.PI),
    phase: 0,
    camYaw: activeMap().SPAWN_YAW ?? Math.PI,
    camPitch: activeMap().SPAWN_PITCH ?? 0.3,
    camDist: activeMap().SPAWN_DIST ?? 5.2,
    dragging: false,
    turn: 0,
    hold: 0, // 方向键已按住多久 → 加速
    runMix: 0,
    slip: 0, // 侧滑角：身体朝向和速度方向的夹角
    skid: 0, // 距上一个鞋印走了多远
    steer: 0, // 漂移打舵：-1 左 / +1 右。按住 Shift 会锁住，松手才清掉
    baseFov: 0,
    vy: 0,
    air: false,
    charging: false,
    charge: 0,
    wantJump: false,
    launch: 0,
    land: 0,
    respawn: 0,
    deathFall: 0,
    deathInit: false,
    skillFlashed: false,
    lunged: false,
    knock: new THREE.Vector3(),
    wulaiCamRestore: false,
    wulaiSavedDist: 5.2,
    wulaiSavedMult: 1,
    wulaiEffDist: 5.2,
    camEyeY: 0,
    // 进图 / 换图 / 画布重建时镜头直接落到跟随位，不从默认远景飞过来
    camSnap: true,
    };
    init.camEyeY = init.pos.y + 1.3;
    if (START_IN_SU7) {
      enterSu7(init);
      init.camYaw = init.yaw;
      init.camEyeY = init.pos.y + 1.15;
    }
    return init;
  });
  // 菜单打开时帧循环是停的，存档要读到正在画面上的这份，不能另找一份可能被清掉的记录
  world.player = s;

  // Canvas remount 时沿用会话里的状态；只清掉跟旧画布绑定的拖拽手势。
  // 新画布的镜头还停在默认远景，这一帧要直接落到跟随位。
  useLayoutEffect(() => {
    s.dragging = false;
    s.camSnap = true;
  }, [s]);

  // 鼠标拖动转视角 + 滚轮缩放。指到怪时左键改走普攻，不转镜头
  useEffect(() => {
    const el = gl.domElement;
    const ndc = new THREE.Vector2();
    const raycaster = new THREE.Raycaster();
    const monsterAt = (clientX, clientY) => {
      if (vehicle.inCar || world.lock || combat.dead) return null;
      const rect = el.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return null;
      ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      const o = raycaster.ray.origin;
      const d = raycaster.ray.direction;
      return pickMonsterOnRay(o.x, o.y, o.z, d.x, d.y, d.z, getMonsterPack());
    };
    const setSword = (on) => {
      el.classList.toggle('sword-cursor', on);
    };
    const setHotspotCursor = (on) => {
      el.classList.toggle('hotspot-cursor', on);
    };
    // 鼠标直接点击场景中的热点（NPC 立牌、箱子、门牌等）：按当前激活 spots() 做射线到立式胶囊近似距离拾取
    const tmpP = new THREE.Vector3();
    const hotspotAt = (clientX, clientY) => {
      if (story.talkId || world.paused || combat.dead || vehicle.inCar) return null;
      const rect = el.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return null;
      ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      const o = raycaster.ray.origin;
      const d = raycaster.ray.direction;
      let best = null;
      let bestLineDist = Infinity;
      for (const spot of spots()) {
        if (!spot || !Number.isFinite(spot.x) || !Number.isFinite(spot.z)) continue;
        const gy = Number.isFinite(spot.y) ? spot.y : terrainHeight(spot.x, spot.z);
        // 三个高度采样点（腰 0.5m、胸 1.05m、头/牌 1.7m）近似一根可点竖条，兼顾矮箱子与立牌门牌
        for (const lift of [0.5, 1.05, 1.7]) {
          tmpP.set(spot.x, gy + lift, spot.z);
          const dx = tmpP.x - o.x, dy = tmpP.y - o.y, dz = tmpP.z - o.z;
          if (d.x * dx + d.y * dy + d.z * dz <= 0) continue; // 镜头背后不拾取
          const lineDist = raycaster.ray.distanceToPoint(tmpP);
          if (lineDist <= 0.85 && lineDist < bestLineDist) {
            bestLineDist = lineDist;
            best = spot;
          }
        }
      }
      return best;
    };
    // 鼠标点按 vs 拖拽转镜头：位移小于阈值才算点按；点在热点上优先交互（不普攻、不转镜头打断点击），拖拽仍转镜头。
    const click = { button: -1, x: 0, y: 0, lx: 0, ly: 0, dist: 0, attacked: false, hotspotId: '' };
    const down = (e) => {
      if (world.paused || story.talkId) return;
      const ae = document.activeElement;
      if (ae && ae !== document.body && typeof ae.blur === 'function') ae.blur();
      if (e.pointerType === 'mouse') {
        click.button = e.button;
        click.x = click.lx = e.clientX;
        click.y = click.ly = e.clientY;
        click.dist = 0;
        click.attacked = false;
        click.hotspotId = '';
        if (e.button === 0) {
          const hs = hotspotAt(e.clientX, e.clientY);
          if (hs) {
            click.hotspotId = hs.id;
            click.attacked = true; // 点在可交互热点上：松开执行交互，绝不误挥刀打它
          } else if (monsterAt(e.clientX, e.clientY)) {
            tryLightAttack(world, { air: s.air });
            click.attacked = true;
            return;
          }
        }
      }
      s.dragging = true;
      el.setPointerCapture?.(e.pointerId);
    };
    const up = (e) => {
      if (e.pointerType === 'mouse' && e.button === click.button) {
        const moved = click.dist + Math.hypot(e.clientX - click.lx, e.clientY - click.ly);
        if (moved < 8 && !world.paused && !story.talkId) {
          if (e.button === 0 && click.hotspotId) {
            const spot = spots().find((s0) => s0 && s0.id === click.hotspotId);
            if (spot) {
              const reach = Math.max(spot.reach ?? HOTSPOT_REACH, 4.5); // 鼠标点场景立牌交互距离（最多 4.5m）
              if (Math.hypot(world.x - spot.x, world.z - spot.z) <= reach) {
                interact(spot.id);
              } else {
                combat.toast = `走近一点再交互：${spot.label || '目标'}`;
                combat.toastAge = 2.0;
              }
            }
          } else if (!click.attacked) {
            if (e.button === 0) keys.press?.(normalizeKeyCode('MouseLeft'));
            else if (e.button === 2) keys.press?.(normalizeKeyCode('MouseRight'));
          }
        }
        click.button = -1;
        click.hotspotId = '';
      }
      s.dragging = false;
      try {
        el.releasePointerCapture?.(e.pointerId);
      } catch {
        // 指针已被浏览器提前释放（如 pointercancel/移出窗口）时忽略释放异常。
      }
    };
    const move = (e) => {
      if (s.dragging) {
        if (e.pointerType === 'mouse' && click.button !== -1) {
          click.dist += Math.hypot(e.clientX - click.lx, e.clientY - click.ly);
          click.lx = e.clientX;
          click.ly = e.clientY;
        }
        const { dx, dy } = pointerDeltaForView(e.movementX, e.movementY, mobileLayout.viewRotation);
        // 指针偶尔会吐出几百像素的跳变，转镜头会甩一下。几猫直接丢掉这种采样
        if (Math.abs(dx) > 400 || Math.abs(dy) > 400) return;
        s.camYaw -= dx * 0.005;
        s.camPitch = clamp(s.camPitch + dy * 0.004, -0.25, 1.15);
        return;
      }
      if (e.pointerType !== 'mouse') return;
      const hoverHs = hotspotAt(e.clientX, e.clientY);
      setHotspotCursor(!!hoverHs);
      setSword(!hoverHs && !!monsterAt(e.clientX, e.clientY));
    };
    const wheel = (e) => {
      e.preventDefault();
      s.camDist = clamp(s.camDist * (1 + Math.sign(e.deltaY) * 0.12), 2.8, 9);
    };
    const loseDrag = () => {
      s.dragging = false;
      click.button = -1;
      click.hotspotId = '';
    };
    const contextMenu = (e) => e.preventDefault();
    el.addEventListener('contextmenu', contextMenu);
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointermove', move);
    el.addEventListener('wheel', wheel, { passive: false });
    const leave = () => { setSword(false); setHotspotCursor(false); };
    window.addEventListener('blur', loseDrag);
    el.addEventListener('pointerleave', leave);
    return () => {
      setSword(false);
      setHotspotCursor(false);
      el.removeEventListener('contextmenu', contextMenu);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('wheel', wheel);
      window.removeEventListener('blur', loseDrag);
    };
  }, [gl, camera, s]);

  const tmp = useRef({
    fwd: new THREE.Vector3(),
    right: new THREE.Vector3(),
    want: new THREE.Vector3(),
    target: new THREE.Vector3(),
    camPos: new THREE.Vector3(),
    mark: new THREE.Vector3(),
    normal: new THREE.Vector3(),
    dir: new THREE.Vector3(),
    tilt: new THREE.Quaternion(),
    spin: new THREE.Quaternion(),
    pitch: new THREE.Quaternion(),
  }).current;

  useFrame(
    guardFrame('hero/Player', (state, dtRaw) => {
    if (world.paused) return;
    // 说话时人站着，镜头仍要跟到跟前。原先在这里 return，开场对话会停在默认远景。
    const talking = !!story.talkId;
    if (talking) {
      s.vel.x = 0;
      s.vel.z = 0;
      s.charging = false;
    }
    // 局部顿帧：只冻结主角自己的动作/移动/蓄力计时（dt=0），不再乘 0.14 慢动作（旧写法顿帧时怪照打、主角硬直反被拉长）。
    // 大招霸体（world.lock）与车内不冻结主角并顺手清掉残留顿帧；镜头平滑用 rawStep 保持实时跟手与震动。
    const rawStep = Math.min(dtRaw, 0.05);
    const hs = consumePlayerHitstop(dtRaw, { bypass: !!vehicle.inCar || !!world.lock });
    const dt = hs.dt;
    // 后撤步计时与位移推进（按实时 rawStep 走，不被顿帧拉长；对话/死亡/车内立刻终止剩余位移）
    let backstepDs = 0;
    if (talking || combat.dead || vehicle.inCar) {
      cancelBackstepMotion();
      backstepState.cd = Math.max(0, backstepState.cd - rawStep);
      backstepState.invuln = Math.max(0, backstepState.invuln - rawStep);
    } else {
      backstepDs = tickBackstep(rawStep);
    }
    updateCarProximity(s.pos.x, s.pos.z);
    if (!combat.dead && !talking) tickMoves(world, dt);

    if (vehicle == null) throw new Error('vehicle runtime 未就绪');
    const inCar = vehicle.inCar;
    if (inCar && fxWrap.current) fxWrap.current.visible = false;
    else if (fxWrap.current) fxWrap.current.visible = true;

    let { x: ix, y: iy, drift: driftKey } = moveAxis(keys.current);
    if (talking || combat.dead || (world.lock && !inCar) || (world.cast && !inCar)) {
      ix = 0;
      iy = 0;
      driftKey = false;
    }

    // ---- 氮气倒计时（触发在上面的 onPress 里）----
    if (drift.boost > 0) drift.boost = Math.max(0, drift.boost - dt);
    const boosting = drift.boost > 0;
    if (world.move === 'skill' && world.striking && !s.skillFlashed) {
      s.skillFlashed = true;
      fx.skill = 0.24;
      fx.shake = Math.max(fx.shake, 0.38);
    }
    if (world.move === 'wulai' && world.striking && !s.skillFlashed) {
      s.skillFlashed = true;
      fx.skill = 0.28;
      fx.shake = Math.max(fx.shake, 0.48);
    }
    if (world.heavy <= 0 && world.move !== 'skill') s.skillFlashed = false;

    const mv = world.move ? moveOf(world.move) : null;
    if (!inCar && mv?.lunge && !s.lunged && world.swing > 0) {
      s.vel.x += Math.sin(s.yaw) * mv.lunge;
      s.vel.z += Math.cos(s.yaw) * mv.lunge;
      s.lunged = true;
    }
    if (world.swing <= 0) s.lunged = false;
    if (mv?.drop && s.air && moveProgress(world) > 0.22) {
      s.vy = Math.min(s.vy, -mv.drop);
    }
    if (fx.skill > 0) fx.skill = Math.max(0, fx.skill - dtRaw);
    if (combat.hurt > 0) combat.hurt = Math.max(0, combat.hurt - dtRaw);
    if (combat.toastAge > 0) combat.toastAge = Math.max(0, combat.toastAge - dt);
    if (combat.wulaiCd > 0) combat.wulaiCd = Math.max(0, combat.wulaiCd - dt);
    if (combat.whirlCd > 0) combat.whirlCd = Math.max(0, combat.whirlCd - dt);
    tickBuffs(dt);
    if (!combat.dead) {
      const st = liveStats();
      combat.mp = Math.min(st.maxMp, combat.mp + dt * mpRegenRate());
    }

    if (combat.dead) {
      if (!s.deathInit) {
        s.deathInit = true;
        notePlayerDown();
        s.deathFall = 0;
        s.respawn = 0;
        s.vel.set(0, 0, 0);
        s.knock.set(0, 0, 0);
        s.vy = 0;
        s.air = false;
        drift.boost = 0;
        if (vehicle.inCar) exitSu7(s);
        if (combat.deathStain) {
          combat.deathStain.x = s.pos.x;
          combat.deathStain.y = s.pos.y;
          combat.deathStain.z = s.pos.z;
        }
      }
      s.respawn += dt;
      combat.deathAge = s.respawn;
      s.deathFall = Math.min(1, s.deathFall + dt / 0.52);
      s.pos.y = terrainHeight(s.pos.x, s.pos.z);
      if (s.respawn >= DEATH_RESPAWN_SEC) {
        const spawn = mapSpawn();
        const ry = terrainHeight(spawn[0], spawn[1]);
        s.pos.set(spawn[0], ry, spawn[1]);
        s.vel.set(0, 0, 0);
        s.knock.set(0, 0, 0);
        s.vy = 0;
        s.air = false;
        s.charging = false;
        s.charge = 0;
        s.respawn = 0;
        s.deathFall = 0;
        s.deathInit = false;
        healTo(0.55);
      }
    } else {
      s.deathInit = false;
      s.deathFall = 0;
    }

    let speed = 0;

    if (combat.dead) {
      s.vel.set(0, 0, 0);
      s.knock.set(0, 0, 0);
      drift.speed = 0;
      drift.sliding = false;
      world.moving = false;
      world.pace = 0;
      poseRef.current = deathPose(s.deathFall);
      if (group.current) {
        group.current.visible = true;
        group.current.position.copy(s.pos);
        group.current.scale.setScalar(1);
        const n = terrainNormal(s.pos.x, s.pos.z, 0.95);
        tmp.tilt.setFromUnitVectors(UP, n);
        tmp.spin.setFromAxisAngle(UP, s.yaw);
        tmp.right.set(Math.cos(s.yaw), 0, -Math.sin(s.yaw));
        tmp.pitch.setFromAxisAngle(tmp.right, (Math.PI / 2) * s.deathFall);
        const q = tmp.tilt.multiply(tmp.spin).multiply(tmp.pitch);
        group.current.quaternion.slerp(q, 1 - Math.exp(-10 * dt));
      }
    } else {
    // ---- 目标速度：氮气 ×3 ----
    tmp.fwd.set(-Math.sin(s.camYaw), 0, -Math.cos(s.camYaw)).normalize();
    tmp.right.set(-tmp.fwd.z, 0, tmp.fwd.x);
    tmp.want.set(0, 0, 0).addScaledVector(tmp.fwd, iy).addScaledVector(tmp.right, ix);
    const moving = tmp.want.lengthSq() > 1e-4;

    const prevSpeed = Math.hypot(s.vel.x, s.vel.z);

    // 车内：前进 + 打方向时自动进漂移，省得同时按「漂」和十字键
    if (inCar && iy > 0 && ix !== 0 && prevSpeed > DRIFT_MIN_SPEED * 0.82) {
      driftKey = true;
    }

    // ---- 跳跃：按下 / 松开走键盘回调（点按不会被帧间隔吃掉），这里只负责蓄力和起跳。
    if (!inCar && s.charging && !s.air && !s.wantJump) {
      s.charge = clamp(s.charge + dt / JUMP_CHARGE_TIME, 0, 1);
    }
    if (!inCar && s.wantJump) {
      if (s.charging && !s.air) {
        const h = lerp(JUMP_H_MIN, JUMP_H_MAX, s.charge);
        s.vy = Math.sqrt(2 * JUMP_GRAVITY * h);
        s.air = true;
        s.launch = 1;
        s.land = 0;
        // 跑跳：当前水平速度整段带进空中，再按奔跑程度往前送一截。
        // 空中不再往地面跑速上拽，所以不会边跑边跳还越跳越慢。
        const runK = smoothstep(prevSpeed, 0.6, RUN_SPEED);
        // 边跑边蓄：蓄得越满，起跳往前送得越多，所以比点按跑跳更远
        const boost = (3.4 + 8.5 * s.charge) * runK;
        if (boost > 0.01) {
          s.vel.x += Math.sin(s.yaw) * boost;
          s.vel.z += Math.cos(s.yaw) * boost;
        }
      }
      s.charging = false;
      s.charge = 0;
      s.wantJump = false;
    }
    if (s.air) s.charging = false;
    drift.jumpCharge = s.charging ? s.charge : 0;
    drift.air = s.air;
    if (s.launch > 0) s.launch = Math.max(0, s.launch - dt / 0.07);
    if (s.land > 0) s.land = Math.max(0, s.land - dt / JUMP_LAND);

    // ---- 漂移：跑起来后按住 Shift，点一下左右就把方向锁住。
    // 之后只按着 Shift 也会持续打舵绕圈；松 Shift 或速度掉下去才结束。
    // 换边（A ↔ D）会立刻改锁。左右符号：yaw -= ix，和走路往哪边拐一致。
    // 空中 / 蓄力时不打舵，不然蹲着还能甩尾。
    if (driftKey && !s.air && !s.charging && prevSpeed > DRIFT_MIN_SPEED) {
      if (ix !== 0) s.steer = Math.sign(ix);
    } else if (s.air || !driftKey) {
      s.steer = 0;
    }
    const drifting = s.steer !== 0;

    // 空中 / 跑着蓄力都把奔跑状态冻住，不会被当成松手而掉速
    s.hold = moving || drifting || s.air || (s.charging && prevSpeed > 0.5) ? s.hold + dt : 0;
    const holdRun = smoothstep(s.hold, 0.15, 1.1); // 按住约 1 秒加到全速
    s.runMix = Math.max(holdRun, boosting ? 1 : 0);
    // 站着蓄力才会越蹲越慢；边跑边蓄保持原速，松手才能跳得更远
    const plant = s.charging && !s.air && prevSpeed < 0.8 && !moving ? 1 - 0.82 * s.charge : 1;
    if (combat.slow > 0) combat.slow = Math.max(0, combat.slow - dt);
    const topSpeed =
      lerp(WALK_SPEED, RUN_SPEED, s.runMix) *
      (boosting ? BOOST_MULT : 1) *
      (inCar ? activeVehicleSpeedMult() : 1) *
      plant *
      (combat.slow > 0 ? 0.72 : 1) *
      playerSpeedMult();

    if (s.air) {
      // 空中：水平速度原样带着走。还按着方向的话只转朝向，不改快慢。
    } else if (drifting) {
      // 每帧按锁住的方向转身体。速度跟不上 → 侧滑角一直在，就能一直漂。
      s.yaw -= s.steer * DRIFT_TURN * dt;
      tmp.want.set(Math.sin(s.yaw), 0, Math.cos(s.yaw)).multiplyScalar(topSpeed);
    } else if (moving) {
      tmp.want.normalize().multiplyScalar(topSpeed);
    } else if (boosting) {
      // 喷氮气时松手也会被推着往前冲
      tmp.want.set(Math.sin(s.yaw), 0, Math.cos(s.yaw)).multiplyScalar(topSpeed);
    }

    if (s.air) {
      if (moving) {
        const mag = Math.hypot(s.vel.x, s.vel.z);
        if (mag > 0.05) {
          tmp.want.normalize();
          const k = 1 - Math.exp(-3.2 * dt);
          s.vel.x = lerp(s.vel.x, tmp.want.x * mag, k);
          s.vel.z = lerp(s.vel.z, tmp.want.z * mag, k);
        }
      }
    } else {
      const grip = drifting ? DRIFT_GRIP : boosting ? 16 : moving ? 11 : 13;
      s.vel.lerp(tmp.want, 1 - Math.exp(-grip * dt));
      if (world.mistLost && !inCar) {
        s.vel.x += Math.cos(s.camYaw) * 0.9 * dt;
        s.vel.z -= Math.sin(s.camYaw) * 0.9 * dt;
      }
    }
    // 击退单独滑，不写进 vel，不然朝向会跟着速度转过去、背对怪物
    if (fx.knockX || fx.knockZ) {
      s.knock.x += fx.knockX;
      s.knock.z += fx.knockZ;
      fx.knockX = 0;
      fx.knockZ = 0;
    }
    const knockFade = Math.exp(-7.5 * dt);
    s.knock.x *= knockFade;
    s.knock.z *= knockFade;
    if (s.knock.lengthSq() < 0.04) s.knock.set(0, 0, 0);
    if (s.vel.lengthSq() < 1e-5) s.vel.set(0, 0, 0);

    if (backstepDs > 0) { s.vel.x = 0; s.vel.z = 0; } // 后撤冲刺段清掉旧奔跑惯性，保证瞬移距离干净可控
    speed = Math.hypot(s.vel.x, s.vel.z);
    drift.speed = speed;
    const stepDx = backstepDs > 0 ? backstepState.dirX * backstepDs : 0;
    const stepDz = backstepDs > 0 ? backstepState.dirZ * backstepDs : 0;
    s.pos.x += (s.vel.x + s.knock.x) * dt + stepDx;
    s.pos.z += (s.vel.z + s.knock.z) * dt + stepDz;
    const limit = mapHalf() - 5;
    s.pos.x = clamp(s.pos.x, -limit, limit);
    s.pos.z = clamp(s.pos.z, -limit, limit);

    const colOpts = inCar || !hasSu7()
      ? { ignoreSu7: true }
      : { car: { carX: vehicle.carX, carZ: vehicle.carZ, carYaw: vehicle.carYaw } };
    const col = resolvePlayerObstacles(s.pos.x, s.pos.z, colOpts);
    if (col.hit) {
      s.pos.x = col.x;
      s.pos.z = col.z;
      const into = s.vel.x * col.nx + s.vel.z * col.nz;
      if (into < 0) {
        s.vel.x -= into * col.nx;
        s.vel.z -= into * col.nz;
      }
      const kIn = s.knock.x * col.nx + s.knock.z * col.nz;
      if (kIn < 0) {
        s.knock.x -= kIn * col.nx;
        s.knock.z -= kIn * col.nz;
      }
    }

    const ground = terrainHeight(s.pos.x, s.pos.z);
    s._gSampleX = s.pos.x; s._gSampleZ = s.pos.z; s._gSampleH = ground;
    if (!inCar && s.air) {
      s.vy -= JUMP_GRAVITY * dt;
      s.pos.y += s.vy * dt;
      if (s.pos.y <= ground && s.vy <= 0) {
        s.pos.y = ground;
        s.vy = 0;
        s.air = false;
        s.land = 1;
        drift.air = false;
      }
    } else {
      s.pos.y = ground;
      s.vy = 0;
    }
    // 脚底离地高度实时同步给 dodgeStore：供所有 Boss 地面范围技能做「跳跃离地够高可躲」判断
    backstepState.playerAirHeight = vehicle.inCar ? 0 : Math.max(0, s.pos.y - ground);

    // ---- 朝向：只跟自己按的方向转。击退是往后滑，脸还对着原来那边，才能连砍。
    const velYaw = speed > 0.3 ? Math.atan2(s.vel.x, s.vel.z) : s.yaw;
    const prevYaw = s.yaw;
    if (!drifting && moving) {
      s.yaw = approachAngle(s.yaw, Math.atan2(tmp.want.x, tmp.want.z), 1 - Math.exp(-11 * dt));
    }
    s.slip = speed > 0.3 ? wrapAngle(velYaw - s.yaw) : 0;

    if (inCar) {
      const blk = resolveDriveBlockers(s.pos.x, s.pos.z, s.yaw);
      if (blk.hit) {
        s.pos.x = blk.x;
        s.pos.z = blk.z;
        const into = s.vel.x * blk.nx + s.vel.z * blk.nz;
        if (into < 0) {
          s.vel.x -= into * blk.nx;
          s.vel.z -= into * blk.nz;
        }
        const kIn = s.knock.x * blk.nx + s.knock.z * blk.nz;
        if (kIn < 0) {
          s.knock.x -= kIn * blk.nx;
          s.knock.z -= kIn * blk.nz;
        }
      }
      syncCarFromPlayer(s);
      applyCarGroundFit(dt);
      s.pos.y = vehicle.carGroundY + vehicle.sink;
    } else {
      if (isSu7PlacementMounted()) applyCarGroundFit(dt); // 车模未在场景挂载时不做每帧 26 次地形贴地采样
    }

    const turnRate = wrapAngle(s.yaw - prevYaw) / Math.max(dt, 1e-3);
    // 漂移时身体往内侧倾，普通转弯只是轻微侧倾
    s.turn = lerp(s.turn, drifting ? clamp(-s.slip * 2.2, -1, 1) : clamp(turnRate / 3, -1, 1), 0.2);

    // ---- 漂移计量 + 盖鞋印 ----
    const sliding = drifting && Math.abs(s.slip) > DRIFT_SLIP && speed > DRIFT_MIN_SPEED;
    drift.sliding = sliding;
    if (sliding) {
      const d = speed * dt;
      drift.dist += d;
      drift.combo += d;
      drift.total += d;
      while (drift.dist >= NITRO_COST && drift.nitro < NITRO_MAX) {
        drift.dist -= NITRO_COST;
        drift.nitro += 1;
      }
      if (drift.nitro >= NITRO_MAX) drift.dist = Math.min(drift.dist, NITRO_COST);
      drift.progress = clamp(drift.dist / NITRO_COST, 0, 1);

      s.skid += d;
      const strength = clamp((Math.abs(s.slip) - DRIFT_SLIP) / 0.9, 0, 1);
      const rx = Math.cos(s.yaw);
      const rz = -Math.sin(s.yaw);
      const step = inCar ? CAR_SKID_STEP : SKID_STEP;
      const trackHalf = inCar ? CAR_TRACK_HALF : 0.11;
      while (s.skid >= step) {
        s.skid -= step;
        for (const side of [-trackHalf, trackHalf]) {
          tmp.mark.set(s.pos.x + rx * side, 0, s.pos.z + rz * side);
          tmp.mark.y = surfaceHeight(tmp.mark.x, tmp.mark.z) + 0.035;
          tmp.normal.copy(terrainNormal(tmp.mark.x, tmp.mark.z, 0.7));
          skidRef?.current?.emit(tmp.mark, velYaw, tmp.normal, strength, { tire: inCar });
        }
      }
    } else {
      drift.combo = 0;
      s.skid = 0;
    }

    // ---- 步态 / 跳跃动作（poseRef 仅车内 DriverBust 半身像消费；步行主角走 RiggedXiaowu 骨骼动画，不读 poseRef） ----
    if (inCar) {
      poseRef.current = CAR_SIT_POSE;
    } else {
      // 非车内不再构造 gaitPose/jumpPose/movePose/blendPose 整套临时姿态对象（原先每帧 15–80 个对象算了无人看）；
      // 只保留 s.phase 步态相位推进，数值公式与原完全一致
      const g = gaitParams(speed, s.runMix);
      if (!s.air) s.phase = (s.phase + Math.min(speed / g.stride, MAX_CADENCE) * dt) % 1;
    }

    if (group.current) {
      group.current.scale.setScalar(1);
      group.current.visible = true;
      group.current.position.copy(s.pos);
      if (inCar) {
        group.current.quaternion.setFromAxisAngle(UP, s.yaw);
      } else {
        // 朝向 + 贴合坡面：先绕 Y 转到朝向，再把"上"方向倒向地表法线（只倒一部分，不然陡坡上人会躺下去）
        // 空中少贴坡，不然跳起来还会跟着地面拧
        const whirl = world.move === 'whirl' && world.swing > 0;
        // 回旋斩只绕竖直轴转，贴坡会把光影拧上下甩；这段站直
        const n = whirl
          ? UP
          : terrainNormal(s.pos.x, s.pos.z, 0.9).lerp(UP, s.air ? 0.85 : 0.5).normalize();
        tmp.tilt.setFromUnitVectors(UP, n);
        tmp.spin.setFromAxisAngle(UP, s.yaw + (world.spin || 0));
        const q = tmp.tilt.multiply(tmp.spin);
        if (world.spin || whirl) group.current.quaternion.copy(q);
        else group.current.quaternion.slerp(q, 1 - Math.exp(-12 * dt));
      }
    }
    world.moving = !inCar && (moving || drifting);
    world.pace = world.moving ? s.runMix : 0;
    } // !combat.dead 移动 / 姿态

    const ground = (s._gSampleX === s.pos.x && s._gSampleZ === s.pos.z) ? s._gSampleH : terrainHeight(s.pos.x, s.pos.z);

    // ---- 冲刺速度线：沿移动方向撒细长条，相对玩家往后退 ----
    if (!combat.dead && boosting && speed > 1) {
      tmp.dir.copy(s.vel).normalize();
      // 起停的 0.18 秒里线条数量跟着淡，不然喷口一灭画面还在刷线
      const env = clamp(drift.boost / 0.18, 0, 1);
      lineRef?.current?.emit(s.pos, tmp.dir, speed, dt, 220 * env);
    }

    // ---- 第三人称相机：注视胸口上方，位置在球面上，并且不穿进地面 ----
    // 水平跟死，高度按几猫的 eyeRate（11）平滑，坡上不会一颠一颠
    const eyeLift = inCar ? 1.15 : 1.3;
    const eyeY = s.pos.y + eyeLift;
    if (typeof s.camEyeY !== 'number' || s.camSnap) s.camEyeY = eyeY;
    else s.camEyeY += (eyeY - s.camEyeY) * (1 - Math.exp(-11 * rawStep));
    tmp.target.set(s.pos.x, s.camEyeY, s.pos.z);
    const cp = Math.cos(s.camPitch);
    const boostK = smoothstep(drift.boost, 0, 0.35);
    let skillZoom = 0;
    let skillFov = 0;
    let effCamDist = clamp(s.camDist * mobileView.camDistMult, 2.8, 9);

    if (world.move === 'wulai') {
      if (!s.wulaiCamRestore) {
        s.wulaiSavedDist = effCamDist;
        s.wulaiSavedMult = mobileView.camDistMult;
        s.wulaiEffDist = s.wulaiSavedDist;
        s.wulaiCamRestore = true;
      }
      const sec = moveProgress(world) * 3;
      const pull = wulaiCamPull(sec);
      const distTarget = clamp(s.wulaiSavedDist * (1 + WULAI_CAM_ZOOM * pull), 2.8, WULAI_CAM_DIST_MAX);
      s.wulaiEffDist = lerp(s.wulaiEffDist, distTarget, 1 - Math.exp(-5.5 * rawStep));
      effCamDist = s.wulaiEffDist;
      skillFov = WULAI_CAM_FOV_EXTRA * pull;
      if (pull > 0.08) {
        const frameK = smoothstep(pull, 0.08, 1);
        const back = frameK * 5.2;
        const lift = frameK * 3.8;
        tmp.target.x += Math.sin(s.yaw) * back;
        tmp.target.z += Math.cos(s.yaw) * back;
        tmp.target.y += lift;
      }
    } else if (s.wulaiCamRestore) {
      s.wulaiEffDist = lerp(s.wulaiEffDist, s.wulaiSavedDist, 1 - Math.exp(-9 * rawStep));
      effCamDist = s.wulaiEffDist;
      skillFov = WULAI_CAM_FOV_EXTRA * clamp(Math.abs(s.wulaiEffDist - s.wulaiSavedDist) / 2.8, 0, 1);
      if (Math.abs(s.wulaiEffDist - s.wulaiSavedDist) < 0.12) {
        s.wulaiCamRestore = false;
        s.camDist = clamp(s.wulaiSavedDist / Math.max(s.wulaiSavedMult, 1e-4), 2.8, 9);
        mobileView.camDistMult = s.wulaiSavedMult;
        effCamDist = clamp(s.camDist * mobileView.camDistMult, 2.8, 9);
      }
    }

    if (world.move !== 'wulai' && world.heavy > 0) {
      const ht = 1 - world.heavy / HEAVY_TIME;
      if (ht < 0.42) {
        const c = ht / 0.42;
        skillZoom = -0.08 * c;
        skillFov = -8 * c;
      } else if (ht < 0.62) {
        skillZoom = 0.16;
        skillFov = 12;
      } else {
        const fade = 1 - (ht - 0.62) / 0.38;
        skillZoom = 0.16 * fade;
        skillFov = 12 * fade;
      }
    }
    // Eteru 5 号陨石（或其它带 zoom 的演示技能）：按 EteruSkillFx 的进度拉远 / 还原
    const eteruPull = clamp(world.eteruCamPull || 0, 0, 1);
    if (eteruPull > 0) {
      effCamDist = clamp(effCamDist * (1 + (ETERU_CAM_ZOOM - 1) * eteruPull), 2.8, ETERU_CAM_DIST_MAX);
      skillFov += ETERU_CAM_FOV_EXTRA * eteruPull;
    }
    if (!inCar && s.land > 0) tmp.target.y -= 0.2 * s.land * s.land;
    tmp.camPos
      .set(Math.sin(s.camYaw) * cp, Math.sin(s.camPitch), Math.cos(s.camYaw) * cp)
      // 跑得快 / 喷氮气时镜头拉远，速度感更强
      .multiplyScalar(
        effCamDist *
          (1 +
            0.12 * s.runMix +
            0.22 * boostK +
            (inCar ? 0.08 * s.runMix + 0.14 * boostK : 0) +
            0.035 * Math.max(0, s.pos.y - ground) +
            skillZoom),
      )
      .add(tmp.target);
    // 镜头不要探出外圈地形，否则贴着空气墙能看见地面断面
    const camLimit = Math.max(mapHalf() - 1, mapHalf() + mapBorder() - 16);
    tmp.camPos.x = clamp(tmp.camPos.x, -camLimit, camLimit);
    tmp.camPos.z = clamp(tmp.camPos.z, -camLimit, camLimit);
    tmp.camPos.y = Math.max(tmp.camPos.y, surfaceHeight(tmp.camPos.x, tmp.camPos.z) + 0.8);
    if (fx.shake > 0) {
      const t = state.clock.elapsedTime;
      const amp = fx.shake * 0.45;
      tmp.camPos.x += Math.sin(t * 47) * amp;
      tmp.camPos.y += Math.sin(t * 31 + 1.2) * amp * 0.55;
      tmp.camPos.z += Math.cos(t * 43) * amp;
      fx.shake = Math.max(0, fx.shake - dtRaw * 1.7);
    }
    if (s.camSnap) {
      camera.position.copy(tmp.camPos);
      s.camSnap = false;
    } else {
      camera.position.lerp(tmp.camPos, 1 - Math.exp(-13 * rawStep));
    }
    // 相机防穿墙（只挡实心墙/月门墩/牌坊柱 OBB，不挡薄摊棚顶）：对平滑后的实际机位再做线段安全约束，
    // 保证拉近立即生效且 lerp 过渡过程也绝不插值穿墙；薄棚布/屋檐的视觉遮挡交给点阵透视孔。
    const camObbs = cameraObstacles();
    // 残碑迷宫改走 20% 透明度透视看墙后人物：不让碑墙触发 cameraSegmentSafeT 把镜头拉到脸上/弹远（杜绝人物忽大忽小）
    const isSteleMazeCam = getMapId() === 'ch8-stele-maze';
    if (!isSteleMazeCam && camObbs.length) {
      const safeT = cameraSegmentSafeT(tmp.target, camera.position, camObbs);
      if (safeT < 1) {
        camera.position.set(
          tmp.target.x + (camera.position.x - tmp.target.x) * safeT,
          tmp.target.y + (camera.position.y - tmp.target.y) * safeT,
          tmp.target.z + (camera.position.z - tmp.target.z) * safeT,
        );
      }
      const minCamY = terrainHeight(camera.position.x, camera.position.z) + 0.35;
      if (camera.position.y < minCamY) camera.position.y = minCamY;
    } else if (isSteleMazeCam) {
      // 只做柔和防沉底（以主角脚底高度为基准），不拉近距离、不缩放人物
      const floorY = s.pos.y + 0.85;
      if (camera.position.y < floorY) camera.position.y += (floorY - camera.position.y) * (1 - Math.exp(-16 * rawStep));
    }
    camera.lookAt(tmp.target);

    // 氮气时把视野拉宽，边缘向后扯动的速度线感
    if (!s.baseFov) s.baseFov = camera.fov;
    const fov = s.baseFov + 13 * boostK + skillFov;
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }

    // 开发期的观察窗口：转向符号 / 侧滑角这些东西从截图上看不出来，
    // 只能靠无头浏览器读这几个数（见 tools 下的 probe_turn 脚本）
    if (import.meta.env.DEV) {
      window.__pl = {
        yaw: s.yaw,
        slip: s.slip,
        x: s.pos.x,
        y: s.pos.y,
        z: s.pos.z,
        vx: s.vel.x,
        vy: s.vy,
        vz: s.vel.z,
        air: s.air,
        moving: world.moving,
        pace: world.pace,
        keys: [...keys.current].join(','),
        charge: s.charge,
        inCar: vehicle.inCar,
        driveSpeed: vehicle.driveSpeed,
        wheelN: vehicle.wheelSpinners?.length ?? 0,
        wheelHub: !!vehicle.wheelHub,
        wheelRotZ: vehicle.wheelSpinners?.[0]?.rotation?.z ?? 0,
      };
      window.__vehicle = vehicle;
      window.__drift = drift;
      window.__combat = combat;
      window.__world = world;
      window.__jump = (charge = 1) => {
        s.charge = charge;
        s.charging = true;
        s.wantJump = true;
      };
      window.__setCharge = (charge = 1) => {
        s.charging = true;
        s.charge = charge;
      };
    }

    world.x = s.pos.x;
    world.y = s.pos.y;
    world.z = s.pos.z;
    world.yaw = s.yaw;
    world.camYaw = s.camYaw;
    world.air = s.air;
    if (!combat.dead) tryPickup(s.pos.x, s.pos.z);

    // 主光跟着玩家走，阴影贴图才够密
    const light = lightRef?.current;
    if (light) {
      light.position.set(s.pos.x - 9, s.pos.y + 16, s.pos.z + 11);
      light.target.position.copy(s.pos);
      light.target.updateMatrixWorld();
    }
    }),
  );

  return (
    <group ref={group}>
      <RiggedXiaowu />
      <group ref={fxWrap}>
        <AttackFx />
        <HeavySkillFx />
        <WhirlFx />
        <WulaiUlt />
      </group>
      <NitroFlame stateRef={flameRef} />
    </group>
  );
}
