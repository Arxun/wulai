import { RUN_SPEED, WALK_SPEED } from '../../../lib/animation/gait';
import { MOVES } from '../../../lib/animation/combatMoves';

// 每一招一段自己的动作，烘焙在 xiaowu-rig.glb 里（tools/cast/rig-xiaowu.mjs）。
// 动作里的时间就是这一招的进度，所以刃落下的那一拍一定在招式表的出伤窗口里。
const ATTACK_CLIP = Object.freeze({
  stab: 'ComboStab',
  cleave: 'ComboCleave',
  slash: 'ComboSlash',
  spin: 'ComboSpin',
  plunge: 'AirPlunge',
  skill: 'SkillSmash',
  whirl: 'SkillWhirl',
  wulai: 'SkillWulai',
});

// 刃打到位的那一刻在各招进度里的位置。刀光、火星和照在刃上的光都对着它。
export const CONTACT = Object.freeze({
  stab: 0.46,
  cleave: 0.5,
  slash: 0.5,
  spin: 0.5,
  plunge: 0.5,
  skill: 0.54,
  wulai: 1.84 / 3,
});

/** 这一招的进度就是动作的进度。只把末尾收住，免得最后一帧绕回开头。 */
export function attackClipPhase(move, progress) {
  return Math.min(0.9999, Math.max(0, progress));
}

/** 武器特效按 0.46 出爆点。把各招自己的落点对到那里。回旋斩不走这里。 */
export function weaponFxPhase(move, progress) {
  const hit = CONTACT[move];
  const t = Math.min(1, Math.max(0, progress));
  if (!hit) return t;
  return t < hit ? (t / hit) * 0.46 : 0.46 + ((t - hit) / (1 - hit)) * 0.54;
}

function attack(move) {
  return {
    clip: ATTACK_CLIP[move] || ATTACK_CLIP.stab,
    mode: 'sync',
    anchor: 'twoHand',
    loops: 1,
    hold: 0,
  };
}

const STAND = { mode: 'loop', loops: 1, hold: 0 };

function stand(armed) {
  return { ...STAND, clip: armed ? 'IdleArmed' : 'Idle', anchor: armed ? 'carry' : null };
}

/** Advance the gait by how far the body actually moved, so the feet stay with the ground. */
export function advanceGaitPhase(phase = 0, step = 0, cycleMeters = 0) {
  if (!(cycleMeters > 0) || !(step > 0) || step > 1.5) return phase;
  return (phase + step / cycleMeters) % 1;
}

/** Meters one cycle should cover at the game's walk or run speed. */
/** Baked Run clip duration in seconds (matches running.duration in tools/cast/rig-xiaowu.mjs). */
export const RUN_CLIP_DURATION = .64;

export function gaitCycleMeters(clip = '', metersPerSecond = 0) {
  // cycle / duration must equal the authored stance foot speed for zero ground slip at any timeScale.
  if (clip.startsWith('Run')) return metersPerSecond > 0 ? metersPerSecond * RUN_CLIP_DURATION : RUN_SPEED * .22;
  if (clip.startsWith('Walk')) return metersPerSecond > 0 ? metersPerSecond * 1.2 : WALK_SPEED * .45;
  return 0;
}

/** Which baked clip follows the game clock. Hit timing stays in MOVES. */
export function playbackFor({
  moving = false, pace = 0, gait = '', air = false, weapon = '', move = '', swinging = false, cast = null,
} = {}) {
  const armed = Boolean(weapon);
  if (cast?.clip) {
    // 施法动作（SealCast / MountainCast）整段按技能时长同步，不走招式表。
    const span = cast.duration > 0 ? cast.duration : 1;
    const progress = Math.min(1, Math.max(0, (cast.t || 0) / span));
    return { clip: cast.clip, mode: 'sync', anchor: armed ? 'carry' : null, loops: 1, hold: 0, cast: true, progress };
  }
  if (swinging && (MOVES[move] || move)) return attack(move);
  if (air) return { clip: 'Jump', mode: 'hold', anchor: armed ? 'carry' : null, loops: 1, hold: .42 };
  if (!moving) return stand(armed);
  const running = gait.startsWith('Run');
  const paceName = pace >= (running ? .42 : .68) ? 'Run' : 'Walk';
  return { ...STAND, clip: armed ? `${paceName}Armed` : paceName, anchor: armed ? 'carry' : null };
}
