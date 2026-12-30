import * as THREE from 'three';
import { mulberry32 } from '../../../lib/math/random';
import { craterHit, hitTest, moveOf, MOVES } from '../../../lib/animation/combatMoves';
import { applyPostureOnHit, postureDamageMult, tickPostureOnMonster, POSTURE_SPEC } from './postureRules';
import {
  bang,
  combat,
  HITSTOP,
  monsterHitstopForHit,
  noteHit,
  playerHitstopForMove,
  fx,
  gainXp,
  liveStats,
  rollDamage,
  rollPlayerHit,
  rollDrops,
  accessoryLifestealHeal,
  spawnFloat,
  takeHit,
  world,
  rollMonsterOnHitStatus,
} from '../stores/combatStore';
import { mapHalf, pickMonsterSpot, terrainHeight } from '../maps/ground';
import { getMapId } from '../maps/registry';
import { isPlayerInvulnerable } from '../stores/dodgeStore';
import { getMonsterPack } from './pack';
import { zangmenPassive } from '../equipment/zangmenPassive';
/** 只引 runtime，避免经 vehicles/index 拉起 Su7Car 与 DriverBust 的循环依赖 */
import { vehicle } from '../vehicles/runtime';
import { MONSTER_KINDS } from './kinds';
import { rollStoryMats } from '../story/relics';
import { rollMeteorIronDrop } from './meteorDrop';

export const DEATH_FADE = 3;
const HP_BAR_DIST = 42;
const FAR_SIM = 78;
/** 界外游魂攻击：前摇收到第 8 帧，第 16 帧推出，整段 28 帧 / 30fps */
export const RIG_ATTACK = { dur: 28 / 30, hit: 16 / 30 };

function strikePlayer(m, spec, dist, tx, tz, resetCd = true) {
  if (isPlayerInvulnerable()) return; // 后撤步无敌帧直接穿过怪物近战，不掉血不减速
  const dmg = rollDamage(spec.atk, liveStats().def);
  const nx = tx / Math.max(dist, 0.2);
  const nz = tz / Math.max(dist, 0.2);
  const playerArmored = Boolean(world.lock || world.move === 'wulai');
  takeHit(dmg, { x: m.x, z: m.z });
  if (m.kind === 'moss' || m.kind === 'mistVine') {
    const resist = liveStats().slowResist || 0;
    combat.slow = Math.max(combat.slow, 3.2 * (1 - resist));
  }
  // 特定怪物攻击附带的冰封/中毒特效（spec.onHitStatus 纯数据声明；后撤步无敌帧已在函数开头提前 return 不挂）
  rollMonsterOnHitStatus(spec);
  if (!world.lock) bang({ knockX: nx * 6.4, knockZ: nz * 6.4 });
  // 交手的另一方也轻微顿一下：怪砍中霸体玩家自己吃 22ms 反震顿帧，砍实则双方同顿 32ms；外部 AI 驱动的 Boss 不改其节奏
  if (!isScriptedDrive(m)) m.hitstop = Math.max(m.hitstop || 0, playerArmored ? HITSTOP.guard : HITSTOP.hit);
  if (resetCd) m.cd = spec.cd;
}

function tickRigAttack(m, spec, dist, tx, tz, dt) {
  // 顿帧冻结帧（dt=0）不推进前摇、不触发命中，也不在冻结帧里新开招
  if (dt <= 0) return;
  m.swing = Math.max(0, (m.swing || 0) - dt);
  if (m.swing <= 0 && dist < spec.range && m.cd <= 0) {
    m.swing = RIG_ATTACK.dur;
    m.swingHit = false;
    m.swingId = (m.swingId || 0) + 1;
    m.cd = spec.cd;
  }
  if (m.swing > 0 && !m.swingHit && m.swing <= RIG_ATTACK.dur - RIG_ATTACK.hit) {
    if (dist < spec.range * 1.15) strikePlayer(m, spec, dist, tx, tz, false);
    m.swingHit = true;
  }
}

const _axis = new THREE.Vector3(0, 1, 0);
const _look = new THREE.Quaternion();

function bossRespawnDelay(spec) {
  const rs = spec.respawnSec;
  if (rs && rs.length >= 2) return rs[0] + Math.random() * (rs[1] - rs[0]);
  return 16 + Math.random() * 14;
}

/** 这一下打出去该用哪种飘字：普通、技能、暴击、灼烧。 */
export function damageFloatLook(mv, crit) {
  const isSkill = mv.id === 'skill' || mv.id === 'whirl' || mv.id === 'wulai';
  if (crit) return { style: 'crit', label: mv.id === 'whirl' ? '暴击' : `${mv.name} · 暴击`, crit: true };
  if (isSkill) return { style: 'skill', label: mv.id === 'whirl' ? '' : mv.name, crit: false };
  return { style: 'enemy', label: '', crit: false };
}

/** 怪物血条：受击时留下一条浅色的延迟扣血，过一小会儿再收掉。 */
export function advanceBarState(m, spec, dt) {
  const hp = Math.max(0, Math.min(1, m.hp / (m.hpMax || spec.hp)));
  if (m.barPrev == null) {
    m.barPrev = hp;
    m.barLag = hp;
    m.barFlash = 0;
    m.barLagDelay = 0;
  }
  if (hp < m.barPrev - 1e-5) {
    m.barLag = Math.max(m.barLag ?? hp, m.barPrev);
    m.barLagDelay = 0.26;
    m.barFlash = 1;
  } else if (hp > m.barPrev + 1e-5) {
    m.barLag = hp;
    m.barFlash = 0;
  } else {
    m.barLagDelay = Math.max(0, (m.barLagDelay || 0) - dt);
    if (m.barLagDelay <= 0) m.barLag += (hp - m.barLag) * (1 - Math.exp(-dt * 6.5));
  }
  if (m.barLag == null || m.barLag < hp) m.barLag = hp;
  m.barFlash = Math.max(0, (m.barFlash || 0) - dt * 4.5);
  m.barPrev = hp;
  return { hp, lag: m.barLag, flash: m.barFlash };
}

/**
 * 单怪一帧（由 Monsters 根组件统一调用，避免 100+ 个 useFrame）
 * 死亡变灰 / 淡出不在这里改材质：Monsters 合批时按 m.dead、m.fade 决定走哪一批。
 * @param refs {{ group, body, bar, fill }} 可能尚未 mount
 */
const MANAGED_HIDDEN_AIS = new Set(['ch8Lord', 'ch9Boss', 'ch9Pin', 'ch9Add', 'ch7Boss']);
const SCRIPTED_DRIVEN_AIS = new Set(['ch8Lord', 'ch9Boss', 'ch9Pin', 'ch7Boss']);
function isManagedHide(m) { return MANAGED_HIDDEN_AIS.has(m.bossAi); }
function isScriptedDrive(m) { return SCRIPTED_DRIVEN_AIS.has(m.bossAi); }

export function tickMonster(m, refs, { dt, dtRaw, camera, frame, frozen = false }) {
  const group = refs.group?.current;
  const body = refs.body?.current;
  const bar = refs.bar?.current;
  const fill = refs.fill?.current;
  const spec = MONSTER_KINDS[m.kind];
  const px = world.x;
  const pz = world.z;
  const dist = Math.hypot(px - m.x, pz - m.z);

  // ch8 血海魔主：未登场/已消散时完全隐藏且不可锁定命中（m.dead=true 让外部目标筛选自动跳过）
  if (isManagedHide(m) && (!m.spawned || m.dissolved)) {
    m.dead = true;
    m.moving = false;
    if (group) group.visible = false;
    if (bar) bar.visible = false;
    return;
  }
  if (isScriptedDrive(m) && m.dead) {
    // 已被打空血：保持可见播专属 Defeat 动作与下沉（由 bloodseaBoss 控制 m.yOffset / m.dissolved）
    if (group) {
      group.visible = true;
      group.position.set(m.x, m.y + (m.yOffset || 0), m.z);
      _look.setFromAxisAngle(_axis, m.yaw);
      group.quaternion.slerp(_look, 1 - Math.exp(-12 * dt));
    }
    if (body) {
      body.scale.setScalar(1);
      body.rotation.z = 0;
    }
    if (bar) bar.visible = false;
    return;
  }

  if (m.dead) {
    m.respawn -= dtRaw;
    m.fade = Math.max(0, (m.fade || 0) - dtRaw);
    const k = m.fade / DEATH_FADE;
    if (group) {
      group.visible = k > 0.01;
      group.position.set(m.x, m.y, m.z);
    }
    if (body) {
      body.scale.setScalar(1);
      body.rotation.z = 0;
    }
    if (bar) bar.visible = false;
    if (m.respawn <= 0 && !m.noRespawn) {
      const anchor = spec.boss && spec.zone?.anchor;
      if (m.respawnAtHome) {
        // 地图指定「回驻守点定时刷新」（如第5/6章精摆小怪）：严格在原 homeX/homeZ 满血复活，不去全图随机挑点掉下栈道
        m.x = m.homeX;
        m.z = m.homeZ;
        m.y = terrainHeight(m.x, m.z);
      } else if (anchor) {
        m.x = anchor[0];
        m.z = anchor[1];
        m.y = terrainHeight(m.x, m.z);
        m.homeX = anchor[0];
        m.homeZ = anchor[1];
      } else {
        const rnd = mulberry32((m.id + 1) * 9973 + Math.floor(performance.now()) % 99991);
        // 这张图不挑复活点就原地复活，不拿别的图的标准来这儿刷怪
        const p = pickMonsterSpot(rnd, spec.zone);
        if (p) {
          m.x = p.x;
          m.z = p.z;
          m.y = p.y;
          m.homeX = p.x;
          m.homeZ = p.z;
        } else {
          m.y = terrainHeight(m.x, m.z);
        }
      }
      m.hp = m.hpMax || spec.hp;
      m.dead = false;
      m.hitstop = 0;
      m.fade = 0;
      m.cd = 1;
      m.hurt = 0;
      m.hitLock = 0;
      m.burnLock = 0;
      m.posture = 0;
      m.postureBrokenT = 0;
      m.postureBroken = false;
      m.postureIdleT = 0;
      m.qiBreakStun = 0;
      m.barPrev = null;
      m.barLag = null;
      m.barFlash = 0;
      if (group) group.visible = true;
    }
    return;
  }

  if (group) group.visible = true;

  const far = dist > FAR_SIM;
  if (far && !isScriptedDrive(m)) {
    if (group) {
      group.position.set(m.x, m.y, m.z);
      _look.setFromAxisAngle(_axis, m.yaw);
      group.quaternion.copy(_look);
    }
    if (bar) bar.visible = false;
    if (frame % 4 !== m.id % 4) return;
  }

  // cd / hurt / stun 都走局部缩放后的 dt：顿帧期间冷却与硬直不被白白消耗，受击形变也定在原帧
  m.cd = Math.max(0, m.cd - dt);
  m.hurt = Math.max(0, m.hurt - dt * 2.4);
  m.stun = Math.max(0, (m.stun || 0) - dt);
  tickPostureOnMonster(m, dt, false);
  m.qiBreakStun = Math.max(0, (m.qiBreakStun || 0) - dt);

  const playerTarget = !vehicle.inCar;

  if (!far) {
    const mv = moveOf(world.move || (world.heavy > 0 ? 'skill' : 'stab'));
    const bodyR = (spec.radius || 0.5) * spec.scale;
    if (playerTarget && m.hitLock <= 0 && hitTest(world, m.x, m.z, bodyR)) {
      const me = liveStats();
      const hit = rollPlayerHit(me.atk * mv.mult, spec.def);
      let dmg = hit.dmg;
      let crit = hit.crit;
      const blocked = Boolean((m.kind === 'guest' || m.bossAi === 'ch9Boss') && m.guarded);
      if (blocked) {
        dmg = Math.max(1, Math.round(dmg * 0.22));
        crit = false;
      }
      // 架势破防期间承伤 +30%（对所有近战招式统一生效）
      dmg = Math.max(1, Math.round(dmg * postureDamageMult(m)));
      let zangmenActiveSwing = false;
      if (combat.weapon === 'zangmen') {
        // 终极魔剑「血狱·葬门」被动「血煞狂潮」：连击叠层增伤（4 秒断档清零，横扫同一刀只叠 1 层）
        dmg = zangmenPassive.boostMainDamage(dmg, performance.now() / 1000).dmg;
        zangmenActiveSwing = true;
      }
      // 机制战阶段锁血下限（仅对显式挂了 m.hpLock 的剧情怪生效）：锁血未解时重击也不会提前斩死或刷经验
      if (m.hpLock != null && m.hp - dmg < m.hpLock) dmg = Math.max(0, m.hp - m.hpLock);
      m.hitLock = mv.hitLock;
      if (dmg <= 0) {
        m.hurt = 0.18;
      } else {
      m.hp -= dmg;
      const lsHeal = accessoryLifestealHeal(dmg, combat.hp, me.maxHp, me.lifesteal);
      if (lsHeal > 0) combat.hp = Math.min(me.maxHp, combat.hp + lsHeal);
      if (zangmenActiveSwing) {
        const zr = zangmenPassive.settleHit({
          target: m,
          candidates: getMonsterPack() || [],
          dealtDmg: dmg,
          crit,
          nowSec: performance.now() / 1000,
          currentHp: combat.hp,
          maxHp: me.maxHp,
        });
        if (zr.heal > 0) combat.hp = Math.min(me.maxHp, combat.hp + zr.heal);
        for (const sp of zr.splashes) {
          const t = sp.target;
          if (!t || t.dead || t.hp <= 0) continue;
          t.hp -= sp.dmg;
          t.hurt = Math.max(t.hurt || 0, 0.35);
          spawnFloat(t.x, (t.y || 0) + 1.35, t.z, `${sp.dmg}`, '#e02444', 1, { style: 'enemy', label: '', crit: false });
          if (t.hp <= 0 && !t.dead) {
            const tSpec = MONSTER_KINDS[t.kind] || spec;
            t.dead = true;
            t.hitstop = 0;
            t.fade = DEATH_FADE;
            t.respawn = bossRespawnDelay(tSpec);
            gainXp(tSpec.xp || 0);
            if (tSpec.drop) rollDrops(tSpec.drop, t.x, t.z, getMapId());
            if (t.extraDrop) rollDrops(t.extraDrop, t.x, t.z, getMapId());
            if (tSpec.storyDrop) rollStoryMats(tSpec.storyDrop);
            rollMeteorIronDrop(t, tSpec);
          }
        }
      }
      const killed = m.hp <= 0;
      if (!killed) {
        const pr = applyPostureOnHit(m, spec, mv.id);
        if (pr.brokenJustNow) {
          // 架势崩解：清格挡、断前摇、延后反击，头顶飘金色「破防！」大字（零音效）
          m.guarded = false;
          m.swing = 0;
          m.swingHit = true;
          m.cd = Math.max(m.cd || 0, POSTURE_SPEC.duration + 0.4);
          spawnFloat(m.x, m.y + 2.05 * (spec.scale || 1), m.z, '破防！', '#ffd24a', 1.25, { style: 'crit', label: '', crit: true });
        }
      }
      m.hurt = crit ? 0.58 : world.move === 'whirl' ? 0.34 : mv.mult >= 1.5 ? 0.5 : 0.36;
      m.stun = mv.mult >= 1.5 ? 0.12 : 0.07;
      m.hitLock = mv.hitLock;
      const face = world.yaw || 0;
      noteHit(m.x, m.y + 1.05, m.z, Math.sin(face), Math.cos(face), crit);
      spawnFloat(m.x, m.y + 1.55 * spec.scale, m.z, `${dmg}`, mv.color, 1, damageFloatLook(mv, crit));
      // 局部顿帧：主角吃 pStop（wulai 扫场为 0、whirl 轻顿、击杀 50ms），活着的目标怪吃 mStop，其他怪不受影响
      const pStop = playerHitstopForMove({ moveId: world.move, mult: mv.mult, crit, guarded: blocked, kill: killed });
      const mStop = killed ? 0 : monsterHitstopForHit({ mult: mv.mult, crit, guarded: blocked });
      if (mStop > 0) m.hitstop = Math.max(m.hitstop || 0, mStop);
      else m.hitstop = 0;
      bang({
        shake: blocked
          ? 0.12
          : crit
            ? 0.33 + Math.min(0.08, mv.mult * 0.025)
            : world.move === 'whirl' ? 0.18 : 0.2 + mv.mult * 0.1,
        stop: pStop,
      });
      if (world.move === 'whirl') fx.skill = Math.max(fx.skill, 0.1);
      if (m.hp <= 0) {
        m.dead = true;
        m.hitstop = 0;
        m.fade = DEATH_FADE;
        m.respawn = bossRespawnDelay(spec);
        gainXp(spec.xp);
        rollDrops(spec.drop, m.x, m.z, getMapId());
        if (m.extraDrop) rollDrops(m.extraDrop, m.x, m.z, getMapId());
        rollStoryMats(spec.storyDrop);
        rollMeteorIronDrop(m, spec);
        return;
      }
      }
    }
    m.hitLock = Math.max(0, m.hitLock - dt);
    m.burnLock = Math.max(0, (m.burnLock || 0) - dt);
    if (playerTarget && m.hp > 0 && m.burnLock <= 0 && craterHit(world, m.x, m.z, bodyR)) {
      const pit = MOVES.wulai;
      const me = liveStats();
      let dmg = rollDamage(me.atk * (pit.craterMult || 0.5), spec.def);
      if ((m.kind === 'guest' || m.bossAi === 'ch9Boss') && m.guarded) dmg = Math.max(1, Math.round(dmg * 0.22));
      if (m.hpLock != null && m.hp - dmg < m.hpLock) dmg = Math.max(0, m.hp - m.hpLock);
      if (dmg > 0) {
      m.hp -= dmg;
      m.hurt = 0.28;
      m.burnLock = pit.craterTick || 0.5;
      spawnFloat(m.x, m.y + 1.45 * spec.scale, m.z, `${dmg}`, '#ff8a3a', 1, { style: 'dot' });
      if (m.hp <= 0) {
        m.dead = true;
        m.hitstop = 0;
        m.fade = DEATH_FADE;
        m.respawn = bossRespawnDelay(spec);
        gainXp(spec.xp);
        rollDrops(spec.drop, m.x, m.z, getMapId());
        if (m.extraDrop) rollDrops(m.extraDrop, m.x, m.z, getMapId());
        rollStoryMats(spec.storyDrop);
        rollMeteorIronDrop(m, spec);
        return;
      }
      } else {
        m.burnLock = pit.craterTick || 0.5;
      }
    }
  }

  if (isScriptedDrive(m)) {
    // 存活 Boss：上面公共受击段已结算完玩家砍击与 XP；这里只同步位置/朝向，招式位移交给 Boss AI
    m.y = terrainHeight(m.x, m.z) + (m.yOffset || 0);
    if (group) {
      group.position.set(m.x, m.y, m.z);
      _look.setFromAxisAngle(_axis, m.yaw);
      group.quaternion.slerp(_look, 1 - Math.exp(-14 * dt));
    }
    if (body) {
      body.scale.setScalar(1);
      body.rotation.z = 0;
    }
    if (bar) bar.visible = false; // 用 BloodseaHud 大号 Boss 血条，头顶不重复画小条
    return;
  }

  if (!frozen) m.moving = false;
  let tx = 0;
  let tz = 0;
  const controlLocked = (m.postureBrokenT || 0) > 0 || (m.qiBreakStun || 0) > 0;
  if (frozen || controlLocked) {
    // 顿帧或架势破防/震气硬直中：不决策移动与出手
  } else if (m.hold) {
    tx = 0;
    tz = 0;
  } else if (playerTarget && dist < spec.aggro && !combat.dead) {
    tx = px - m.x;
    tz = pz - m.z;
    if (spec.rig) {
      tickRigAttack(m, spec, dist, tx, tz, dt);
    } else if (dist < spec.range && m.cd <= 0) {
      strikePlayer(m, spec, dist, tx, tz);
    }
  } else {
    m.wander -= dt;
    const area = m.zone;
    if (area) {
      const out = m.x < area.x0 || m.x > area.x1 || m.z < area.z0 || m.z > area.z1;
      if (out) {
        tx = m.homeX - m.x;
        tz = m.homeZ - m.z;
      } else {
        if (m.wander <= 0) {
          const px = area.x0 + Math.random() * (area.x1 - area.x0);
          const pz = area.z0 + Math.random() * (area.z1 - area.z0);
          m.wx = px - m.x;
          m.wz = pz - m.z;
          m.wander = 1.6 + Math.random() * 2.4;
        }
        tx = m.wx;
        tz = m.wz;
      }
    } else {
      if (m.wander <= 0) {
        m.wx = (Math.random() * 2 - 1) * 5;
        m.wz = (Math.random() * 2 - 1) * 5;
        m.wander = 1.4 + Math.random() * 2.2;
      }
      tx = m.wx;
      tz = m.wz;
      const [lo, hi] = spec.zone?.height || [-99, 99];
      const leash = spec.leash ?? 14;
      if (m.y < lo + 0.4 || m.y > hi - 0.4 || Math.hypot(m.x - m.homeX, m.z - m.homeZ) > leash) {
        tx = m.homeX - m.x;
        tz = m.homeZ - m.z;
      }
    }
  }
  const len = Math.hypot(tx, tz);
  if (!frozen) m.moving = Boolean(!m.stun && !controlLocked && len > 0.15 && dist > spec.range * 0.85);
  // 顿帧(frozen)时保持当前位置不移动：原先 frozen 下 tx/tz=0 而 m.moving 残留 true，(0/0)*0=NaN 会把活怪坐标变成 NaN 直接蒸发
  if (!frozen && m.moving && Number.isFinite(len) && len > 0.15) {
    const step = spec.speed * dt;
    m.x += (tx / len) * step;
    m.z += (tz / len) * step;
    m.yaw = Math.atan2(tx, tz);
  }
  // 停下出手时也要面向玩家，不然攻击动作看着像打空气（顿帧冻结时朝向一并锁住）。
  if (!frozen && !controlLocked && !m.hold && playerTarget && !combat.dead && dist < spec.aggro && dist > 0.05) {
    m.yaw = Math.atan2(px - m.x, pz - m.z);
  }
  // 兜底自愈：若旧会话/外部驱动遗留了非有限坐标(NaN)，拉回驻守点 homeX/homeZ 恢复可见，避免永远隐形不刷新
  if (!Number.isFinite(m.x) || !Number.isFinite(m.z)) {
    m.x = Number.isFinite(m.homeX) ? m.homeX : 0;
    m.z = Number.isFinite(m.homeZ) ? m.homeZ : 0;
    m.moving = false;
    m._gx = undefined;
  }
  const limit = mapHalf() - 6;
  m.x = THREE.MathUtils.clamp(m.x, -limit, limit);
  m.z = THREE.MathUtils.clamp(m.z, -limit, limit);
  const mId = getMapId();
  // 维护约束：站桩怪按 x/z 去重采样高度；若未来做升降台等直接抬 m.y 不改 x/z 的外部机制，外部改完 m.y 后需把 m._gx 置为 undefined。
  if (m._gx !== m.x || m._gz !== m.z || m._gm !== mId || !Number.isFinite(m.y)) {
    m.y = terrainHeight(m.x, m.z);
    m._gx = m.x; m._gz = m.z; m._gm = mId;
  }

  const pbNow = m.postureBrokenT || 0;
  const kneelK = pbNow > 0 ? Math.max(0, Math.min(1, (POSTURE_SPEC.duration - pbNow) / 0.18, pbNow / 0.3)) : 0;
  if (group) {
    group.position.set(m.x, m.y - 0.38 * kneelK, m.z);
    _look.setFromAxisAngle(_axis, m.yaw);
    group.quaternion.slerp(_look, 1 - Math.exp(-8 * dt));
    if (kneelK > 0) group.rotateX(0.55 * kneelK);
  }
  if (body) {
    const punch = 1 + m.hurt * 1.15;
    body.scale.setScalar(punch);
    body.rotation.z = Math.sin(m.hurt * 22) * 0.28;
  }

  const showBar = dist < HP_BAR_DIST && (dist < 30 || m.hp < (m.hpMax || spec.hp) || (m.barFlash || 0) > 0);
  if (bar) {
    bar.visible = showBar;
    if (showBar && camera) bar.lookAt(camera.position);
  }
  if (showBar && fill?.material?.uniforms) {
    const state = advanceBarState(m, spec, dt);
    const u = fill.material.uniforms;
    u.uHp.value = state.hp;
    u.uLag.value = state.lag;
    u.uFlash.value = state.flash;
  }
}
