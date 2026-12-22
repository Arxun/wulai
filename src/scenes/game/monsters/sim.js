import * as THREE from 'three';
import { mulberry32 } from '../../../lib/math/random';
import { craterHit, hitTest, moveOf, MOVES } from '../../../lib/animation/combatMoves';
import {
  bang,
  combat,
  noteHit,
  fx,
  gainXp,
  liveStats,
  rollDamage,
  rollDrops,
  spawnFloat,
  takeHit,
  world,
} from '../stores/combatStore';
import { mapHalf, pickMonsterSpot, terrainHeight } from '../maps/ground';
/** 只引 runtime，避免经 vehicles/index 拉起 Su7Car 与 DriverBust 的循环依赖 */
import { vehicle } from '../vehicles/runtime';
import { MONSTER_KINDS } from './kinds';
import { rollStoryMats } from '../story/relics';

export const DEATH_FADE = 3;
const HP_BAR_DIST = 42;
const FAR_SIM = 78;
/** 界外游魂攻击：前摇收到第 8 帧，第 16 帧推出，整段 28 帧 / 30fps */
export const RIG_ATTACK = { dur: 28 / 30, hit: 16 / 30 };

function strikePlayer(m, spec, dist, tx, tz, resetCd = true) {
  const dmg = rollDamage(spec.atk, liveStats().def);
  const nx = tx / Math.max(dist, 0.2);
  const nz = tz / Math.max(dist, 0.2);
  takeHit(dmg);
  if (m.kind === 'moss' || m.kind === 'mistVine') {
    const resist = liveStats().slowResist || 0;
    combat.slow = Math.max(combat.slow, 3.2 * (1 - resist));
  }
  if (!world.lock) bang({ knockX: nx * 6.4, knockZ: nz * 6.4 });
  if (resetCd) m.cd = spec.cd;
}

function tickRigAttack(m, spec, dist, tx, tz, dt) {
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

/**
 * 单怪一帧（由 Monsters 根组件统一调用，避免 100+ 个 useFrame）
 * 死亡变灰 / 淡出不在这里改材质：Monsters 合批时按 m.dead、m.fade 决定走哪一批。
 * @param refs {{ group, body, bar, fill }} 可能尚未 mount
 */
export function tickMonster(m, refs, { dt, dtRaw, camera, frame }) {
  const group = refs.group?.current;
  const body = refs.body?.current;
  const bar = refs.bar?.current;
  const fill = refs.fill?.current;
  const spec = MONSTER_KINDS[m.kind];
  const px = world.x;
  const pz = world.z;
  const dist = Math.hypot(px - m.x, pz - m.z);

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
      if (anchor) {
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
      m.hp = spec.hp;
      m.dead = false;
      m.fade = 0;
      m.cd = 1;
      m.hurt = 0;
      m.hitLock = 0;
      m.burnLock = 0;
      if (group) group.visible = true;
    }
    return;
  }

  if (group) group.visible = true;

  const far = dist > FAR_SIM;
  if (far) {
    if (group) {
      group.position.set(m.x, m.y, m.z);
      _look.setFromAxisAngle(_axis, m.yaw);
      group.quaternion.copy(_look);
    }
    if (bar) bar.visible = false;
    if (frame % 4 !== m.id % 4) return;
  }

  m.cd = Math.max(0, m.cd - dt);
  m.hurt = Math.max(0, m.hurt - dtRaw * 2.4);
  m.stun = Math.max(0, (m.stun || 0) - dtRaw);

  const playerTarget = !vehicle.inCar;

  if (!far) {
    const mv = moveOf(world.move || (world.heavy > 0 ? 'skill' : 'stab'));
    const bodyR = (spec.radius || 0.5) * spec.scale;
    if (playerTarget && m.hitLock <= 0 && hitTest(world, m.x, m.z, bodyR)) {
      const me = liveStats();
      let dmg = rollDamage(me.atk * mv.mult, spec.def);
      if (m.kind === 'guest' && m.guarded) dmg = Math.max(1, Math.round(dmg * 0.22));
      m.hp -= dmg;
      m.hurt = world.move === 'whirl' ? 0.34 : mv.mult >= 1.5 ? 0.5 : 0.36;
      m.stun = mv.mult >= 1.5 ? 0.12 : 0.07;
      m.hitLock = mv.hitLock;
      const face = world.yaw || 0;
      noteHit(m.x, m.y + 1.05, m.z, Math.sin(face), Math.cos(face));
      spawnFloat(m.x, m.y + 1.55 * spec.scale, m.z, `-${dmg}`, mv.color, mv.mult >= 1.5 ? 1.35 : 1.08);
      bang({
        shake: world.move === 'whirl' ? 0.18 : 0.2 + mv.mult * 0.1,
        stop: world.move === 'wulai' ? 0 : world.move === 'whirl' ? 0.022 : 0.05 + mv.mult * 0.025,
      });
      if (world.move === 'whirl') fx.skill = Math.max(fx.skill, 0.1);
      if (m.hp <= 0) {
        m.dead = true;
        m.fade = DEATH_FADE;
        m.respawn = bossRespawnDelay(spec);
        gainXp(spec.xp);
        rollDrops(spec.drop, m.x, m.z);
        rollStoryMats(spec.storyDrop);
        return;
      }
    }
    m.hitLock = Math.max(0, m.hitLock - dt);
    m.burnLock = Math.max(0, (m.burnLock || 0) - dt);
    if (playerTarget && m.hp > 0 && m.burnLock <= 0 && craterHit(world, m.x, m.z, bodyR)) {
      const pit = MOVES.wulai;
      const me = liveStats();
      let dmg = rollDamage(me.atk * (pit.craterMult || 0.5), spec.def);
      if (m.kind === 'guest' && m.guarded) dmg = Math.max(1, Math.round(dmg * 0.22));
      m.hp -= dmg;
      m.hurt = 0.28;
      m.burnLock = pit.craterTick || 0.5;
      spawnFloat(m.x, m.y + 1.45 * spec.scale, m.z, `-${dmg}`, '#ff4a12', 0.95);
      if (m.hp <= 0) {
        m.dead = true;
        m.fade = DEATH_FADE;
        m.respawn = bossRespawnDelay(spec);
        gainXp(spec.xp);
        rollDrops(spec.drop, m.x, m.z);
        rollStoryMats(spec.storyDrop);
        return;
      }
    }
  }

  m.moving = false;
  let tx = 0;
  let tz = 0;
  if (m.hold) {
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
  m.moving = Boolean(!m.stun && len > 0.15 && dist > spec.range * 0.85);
  if (m.moving) {
    const step = spec.speed * dt;
    m.x += (tx / len) * step;
    m.z += (tz / len) * step;
    m.yaw = Math.atan2(tx, tz);
  }
  const limit = mapHalf() - 6;
  m.x = THREE.MathUtils.clamp(m.x, -limit, limit);
  m.z = THREE.MathUtils.clamp(m.z, -limit, limit);
  m.y = terrainHeight(m.x, m.z);

  if (group) {
    group.position.set(m.x, m.y, m.z);
    _look.setFromAxisAngle(_axis, m.yaw);
    group.quaternion.slerp(_look, 1 - Math.exp(-8 * dt));
  }
  if (body) {
    const punch = 1 + m.hurt * 1.15;
    body.scale.setScalar(punch);
    body.rotation.z = Math.sin(m.hurt * 22) * 0.28;
  }

  const showBar = dist < HP_BAR_DIST;
  if (bar) {
    bar.visible = showBar;
    if (showBar && camera) bar.lookAt(camera.position);
  }
  if (showBar && fill) {
    const barW = spec.boss ? 1.55 : 0.7;
    const t = Math.max(0, m.hp / spec.hp);
    fill.scale.x = Math.max(0.001, t);
    fill.position.x = -(barW * (1 - t)) / 2;
    if (spec.boss) fill.material.color.set(t > 0.35 ? '#ff5030' : '#ffcc44');
    else fill.material.color.set(t > 0.35 ? '#e0543a' : '#ffcc44');
  }
}
