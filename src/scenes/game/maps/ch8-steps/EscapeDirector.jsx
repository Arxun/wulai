import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { urlParam } from '../../../../lib/hooks/useUrlParams';
import { world } from '../../stores/combatStore';
import { story } from '../../story/storyStore';
import { playStoryFade } from '../../story/storyFade';
import { grantSu7, hasSu7 } from '../../story/ride';
import { getMonsterPack } from '../../monsters/pack';
import { enterSu7, distToCarCenter, updateCarProximity, CAR_INTERACT_DIST, vehicle, parkVehicleOnMap } from '../../vehicles/runtime';
import { peekPlayerState } from '../../stores/gameSession';
import { drift } from '../../stores/driftStore';
import { releaseMobileHolds } from '../../mobile/mobileInputStore';
import { cancelMouseAuto } from '../../hero/mouseAutoControl';
import { loadCh8Module } from '../../story/ch8Bridge';
import {
  escape, startBloodseaEscape, stopBloodseaEscape, tickBloodseaEscape, completeBloodseaEscape,
  configureBloodseaEscape, resolveWellGateFinish,
} from '../../story/bloodseaEscape';
import { ROUTE, ROUTE_CUM_LEN, ROUTE_TOTAL_LEN, LOOKOUTS, POINTS, START_PLAZA, END_PLAZA } from './layout';
import { terrainHeight, edgeOver } from './heightfield';

let carScriptShown = false;

/** 在逃亡失败/重试时把人和车都拉回起点安全位置（不掉装备不 Game Over），并彻底清零漂移/速度/氮气/残留输入。 */
export function resetToStart(mod) {
  const s = peekPlayerState?.() || null;
  // 先清车上状态与移动向量，避免带着车速或侧滑舵量回到起点后继续漂移转圈
  vehicle.inCar = false;
  vehicle.driveSpeed = 0;
  if (s) {
    s.vel?.set(0, 0, 0);
    s.knock?.set(0, 0, 0);
    s.steer = 0;          // 漂移打舵清零（Player.jsx 漂移角由它驱动）
    s.lunged = false;
    s.charging = false;
    s.charge = 0;
    s.wantJump = false;
    s.vy = 0;
    s.air = false;
    if (s.mouseAuto) cancelMouseAuto(s.mouseAuto);
  }
  // 氮气加速与漂移进度一并归零（防止重生瞬间被残留 boost 火箭推走）
  drift.boost = 0;
  drift.sliding = false;
  drift.speed = 0;
  drift.dist = 0;
  drift.combo = 0;
  // 释放移动端可能卡住的「漂」(ShiftLeft) 虚拟键与摇杆模拟量
  try { releaseMobileHolds(); } catch { /* 非浏览器测试环境忽略 */ }

  mod.moveCh8Player(START_PLAZA.x, START_PLAZA.z, 0, true);
  if (s) { s.steer = 0; s.vel?.set(0, 0, 0); }
  // 车停回起点车位并刷新上车近距状态，玩家落地直接点「上车」即可再跑
  parkVehicleOnMap();
  vehicle.driveSpeed = 0;
  vehicle.fitStable = false;
  try { updateCarProximity(START_PLAZA.x, START_PLAZA.z); } catch { /* ignore */ }
}

function launchEscape(mod, isRetry = false) {
  configureBloodseaEscape(ROUTE, ROUTE_CUM_LEN, ROUTE_TOTAL_LEN);
  const startS = 0;
  startBloodseaEscape({
    onFail: () => {
      resetToStart(mod);
    },
    onEvent: (ev) => {
      if (ev === 'floodWarning') {
        mod.ch8Banner('血潮淹到脚边了！往前跑！', 2.2);
      } else if (ev === 'fail') {
        mod.ch8Toast('血潮把你卷回了起点——不掉装备，换口气再冲一次！', 4.2);
      } else if (ev === 'rockNear') {
        // 仅视觉轻震由 HUD/镜头自然带（不掉血）
      }
    },
  });
  escape.playerS = startS;
  mod.ch8Banner('血潮涌上来了！往山顶古井冲！', 3.8);
  mod.ch8Subtitle('青芜', '它们跟上来了！别回头打，沿旧门阶往山顶跑——宽路段咱们开车冲！', 5.0);
  void isRetry;
}

export default function EscapeDirector() {
  const drill = urlParam.bool('drill');
  const modRef = useRef(null);
  const finishing = useRef(false);
  const finishWarned = useRef(false);

  useEffect(() => {
    configureBloodseaEscape(ROUTE, ROUTE_CUM_LEN, ROUTE_TOTAL_LEN);
    let alive = true;
    loadCh8Module().then((mod) => {
      if (!alive) return;
      modRef.current = mod;

      mod.setEscapeHudProvider(() => ({
        on: escape.on,
        timeLeft: escape.timeLeft,
        totalTime: escape.totalTime,
        gap: escape.gap,
        submerge: escape.submerge,
        failedCount: escape.failedCount,
      }));

      const beginCarAndEscape = (autoStart) => {
        // 车契剧情：圆前五章 SU7 为什么没出现，并保障玩家本章能开车提速
        grantSu7();
        const afterCar = () => {
          carScriptShown = true;
          mod.patchCh8({ carScriptSeen: true });
          mod.ch8Toast('SU7 就在起点广场！靠近直接点「上车」或按 F 上车，开车沿旧门阶冲上山！', 5.5);
          if (autoStart) launchEscape(mod);
        };
        if (!mod.getCh8().carScriptSeen && !carScriptShown) {
          // 旗标在播前写，跳过不丢
          mod.patchCh8({ carScriptSeen: true });
          carScriptShown = true;
          mod.playCh8Dialog([
            mod.ch8Line('qingwu', '后面的红水涨起来了！这条旧门阶这么长，两条腿跑不完怎么办……'),
            mod.ch8Line('xiaowu', '有办法。车机里那道车契跟山缝的车辙是通的——眼前这段古门阶又宽又直，接得住它！'),
            mod.ch8Line('qingwu', '你是说黄山谷底找回来的那辆青蓝色铁车？它真能顺着山缝，从那么远叫到这儿来？'),
            mod.ch8Line('narr', '小武把掌心山印按在胸前衣襟上，借着车契那道淡金纹路往前一引——残门外的宽石道上，两束熟悉的车灯穿透血雾，直直照了过来。那道印只在接山缝的宽车辙处才亮，换了别处窄街根本不应。'),
            mod.ch8Line('xiaowu', '接过来了！这条旧门阶又宽又直，正是古车辙走的路——我叫它到跟前，咱们上车冲出去！'),
          ], afterCar);
        } else {
          afterCar();
        }
      };

      const finishToWell = (preview = false) => {
        const stF = mod.getCh8();
        const fightDone = Boolean(stF.CH08_wanning_fight_done && stF.CH08_bloodsea_boss_defeated);
        const decision = resolveWellGateFinish({ fightDone, drill, preview });
        // trialStop：未完成对峙的正式模式到顶只结束本次试跑计时，绝不写主线结局旗标或切古井
        if (decision.mode === 'trialStop') {
          if (escape.on) stopBloodseaEscape();
          if (!finishWarned.current) {
            finishWarned.current = true;
            mod.ch8Toast('试跑抵达山顶——正式撤退需先守到晚宁停手并打退血海魔主（本次不结算结局）', 4.5);
            mod.ch8Subtitle('青芜', '不能就这么把她丢在下面……先回浅滩完成对峙、打退魔主，再来走这条路。', 4.8);
          }
          return;
        }
        if (finishing.current) return;
        finishing.current = true;
        finishWarned.current = false;
        const res = completeBloodseaEscape() || { timeLeft: 0, bonusXp: 0 };
        mod.ch8Toast('冲上了古井引魂石门！正在退回观后古井……', 3.5);
        mod.playCh8Dialog([
          mod.ch8Line('narr', res.timeLeft > 0 && escape.escapeCount <= 2
            ? '最后一段石阶被甩在身后。血潮撞在古井石门外的石坎上，退了半寸。'
            : '跌撞着扑进古井石阶的那一刻，身后的潮声终于远了。'),
          mod.ch8Line('xiaowu', '她还在下面……可她认不出我了。'),
          mod.ch8Line('qingwu', '先回观里。要找能让她自己走回来的路，不能在这儿陪她一起被泡掉记性。'),
          mod.ch8Line('narr', '井口有风铃响了一下，很轻。天还没亮。'),
        ], () => {
            mod.completeCh8RetreatToWell({ timeLeft: res.timeLeft, bonusXp: res.bonusXp, allowUnfinished: decision.allowUnfinished }).catch(() => {});
          finishing.current = false;
        });
      };

      const handler = {
        spots() {
          const list = [];
          if (!escape.on) {
            list.push({ id: 'ch8StartEscape', label: '血潮撤离（开启限时逃亡）', x: 0, z: 72.5, reach: 4.2, priority: 1 });
          }
          // 去掉「召唤 SU7」热点（避免站在车边交互却反复重新叫车）：车在身边范围内时只给「直接上车」交互
          if (!vehicle.inCar && hasSu7() && distToCarCenter(world.x, world.z) <= CAR_INTERACT_DIST) {
            list.push({ id: 'ch8BoardCar', label: '上车（SU7）', x: vehicle.carX, z: vehicle.carZ, reach: CAR_INTERACT_DIST, priority: 2 });
          }
          for (const l of LOOKOUTS) {
            list.push({ id: l.id, label: '回望血海里的晚宁', x: l.standX, z: l.standZ - 2.2, reach: 3.4 });
          }
          list.push({ id: 'finishAtWellGate', label: '钻进古井石阶（回古井）', x: POINTS.finish.x, z: POINTS.finish.z, reach: 4.2 });
          void terrainHeight;
          return list;
        },
        interact(id) {
          if (id === 'ch8StartEscape') {
            const stE = mod.getCh8();
            if (!(stE.CH08_wanning_fight_done && stE.CH08_bloodsea_boss_defeated)) {
              // 自由观光玩家想体验逃亡也允许开启！只是不结算主线完成，只体验逃生玩法
              mod.ch8Toast('试跑逃亡：到山顶可结束本次计时（正式回古井需先守到晚宁停手并打退血海魔主）', 4.2);
            }
            launchEscape(mod);
            return true;
          }
          if (id === 'ch8BoardCar') {
            // 点交互直接上车（不再重新召唤车）
            if (!vehicle.inCar && hasSu7() && distToCarCenter(world.x, world.z) <= CAR_INTERACT_DIST + 0.5) {
              const s = peekPlayerState?.();
              if (s) {
                enterSu7(s);
                updateCarProximity(world.x, world.z);
                mod.ch8Toast('已上车！踩油门沿旧门阶冲上山！', 2.6);
              }
            }
            return true;
          }
          const lk = LOOKOUTS.find((l) => l.id === id);
          if (lk) {
            const seenKey = `seen_${lk.id}`;
            const first = !mod.getCh8()[seenKey];
            mod.patchCh8({ [seenKey]: true });
            const lines = {
              lookBack1: [
                mod.ch8Line('narr', '从下层回望台往南望：暗红色的海还在那里，那一点白还站在原来的位置，像一动也没动过。'),
                mod.ch8Line('xiaowu', '她还在看这边……不，她只是在看这片水。'),
              ],
              lookBack2: [
                mod.ch8Line('narr', '往上爬了几十丈再回头，她已经小得像水面上的一粒盐。头顶那道冷光缝还照着她。'),
                mod.ch8Line('qingwu', '别看太久。她看不见你，可血潮看得见我们。'),
              ],
              lookBack3: [
                mod.ch8Line('narr', '山脊快把视线挡住了。那一点白缩成小小的一点，转眼就会被岩角吃掉。'),
                mod.ch8Line('xiaowu', '我记得那个方向。一定会再来。'),
              ],
            }[lk.id];
            if (first) gainXp(300);
            mod.ch8Subtitle('', lines[0].text, 6.5);
            setTimeout(() => {
              if (!story.talkId) mod.ch8Subtitle('', lines[1].text, 5.5);
            }, 3200);
            return true;
          }
          if (id === 'finishAtWellGate') {
            finishToWell(true);
            return true;
          }
          return false;
        },
        tick(dt, opts) {
          // 1) 逃亡计时推进
          // 终点触发圈：到山顶石门附近自动结算（未完成对峙只停表记试跑，绝不误写结局；走远后重置提示节流）
          const nearEnd = Math.hypot(world.x - END_PLAZA.x, world.z - (END_PLAZA.z - 2)) < 6.2;
          if (!nearEnd) finishWarned.current = false;
          if (!finishing.current && nearEnd && (escape.on || mod.bloodseaCanEscapeMain?.())) finishToWell(false);
          if (escape.on) {
            tickBloodseaEscape(dt, {
              playerX: world.x,
              playerZ: world.z,
              paused: Boolean(story.talkId),
            });
          }
          // 2) 血魔怪不踩深水、不离开路线外太远
          const pack = getMonsterPack();
          for (const m of pack) {
            if (m.dead) continue;
            if (edgeOver(m.x, m.z) > -0.5) {
              m.x = m.homeX;
              m.z = m.homeZ;
            }
            m.y = terrainHeight(m.x, m.z);
          }
        },
        enter({ drill: isDrill }) {
          configureBloodseaEscape(ROUTE, ROUTE_CUM_LEN, ROUTE_TOTAL_LEN);
          if (isDrill) {
            // 试玩进入：有车可开、可自由观光也可随时开启逃亡
            grantSu7();
            mod.ch8Toast('旧门阶退路：靠近 SU7 点「上车」直接开车冲上山顶！起点也可开启血潮倒计时逃亡', 6.0);
            return;
          }
          // 正式从血海战后过来（已打完晚宁且打退血海魔主）→ 播车契剧情并自动开逃亡
          const stNow = mod.getCh8();
          const canMainNow = Boolean(stNow.CH08_wanning_fight_done && stNow.CH08_bloodsea_boss_defeated);
          if (canMainNow && !escape.finished) {
            beginCarAndEscape(true);
          } else {
            // 自由探索进入：给车契剧情开放车辆，但不强制开倒计时，可自由爬山看风景
            beginCarAndEscape(false);
          }
        },
      };

      mod.registerCh8MapHandler('ch8-steps', handler);
      mod.enterCh8Scene({ drill, mapId: 'ch8-steps' });
    });
    return () => {
      alive = false;
      modRef.current = null;
      stopBloodseaEscape();
      loadCh8Module().then((mod) => {
        mod.setEscapeHudProvider(null);
        mod.unregisterCh8MapHandler('ch8-steps');
      }).catch(() => {});
    };
  }, [drill]);

  useFrame((_, dt) => {
    if (modRef.current) modRef.current.tickCh8Director(Math.min(dt, 0.1), { mapId: 'ch8-steps', drill });
  });

  return null;
}
