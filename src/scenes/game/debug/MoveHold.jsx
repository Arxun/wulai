import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { MOVES } from '../../../lib/animation/combatMoves';
import { impacts } from '../skills/fx/impacts';
import { combat, world } from '../stores/combatStore';

/**
 * 开发用定格：把一招停在某个进度上，方便截图看动作和特效对不对。
 *
 *   /wulai/?drill=1&hold=1#move=cleave&p=0.52&cam=1.2,0.4,6&age=0.07&weapon=iron
 *
 *   move    stab | cleave | slash | spin | plunge | skill | whirl | wulai
 *   p       这一招走到哪（0~1）
 *   cam     镜头：绕人的角度（0 在身后，3.14 在正面）, 俯角, 距离
 *   age     落地特效过了多少秒（有落地的招才用）
 *   weapon  wood | iron | frost | ember | storm | blood
 *
 * 参数写在 # 后面，改了不用重新加载。去掉 move 就松开，游戏照常跑。
 */

const WAIT_FRAMES = 60;

function readSpec() {
  const params = new URLSearchParams(location.hash.slice(1));
  const move = params.get('move');
  if (!move || !Object.hasOwn(MOVES, move)) return null;
  const cam = (params.get('cam') || '0.6,0.35,6').split(',').map(Number);
  return {
    move,
    p: Math.min(0.999, Math.max(0, Number(params.get('p') ?? 0.5))),
    camYaw: cam[0] || 0,
    camPitch: cam[1] || 0,
    camDist: cam[2] || 6,
    age: params.has('age') ? Number(params.get('age')) : null,
    weapon: params.get('weapon'),
  };
}

function whirlSpin(seconds) {
  const turn = seconds / MOVES.whirl.pulse;
  const whole = Math.floor(turn);
  const part = turn - whole;
  const eased = part < 0.55 ? (part / 0.55) ** 0.78 * 0.55 : 0.55 + ((part - 0.55) / 0.45) * 0.45;
  return (whole + eased) * Math.PI * 2;
}

function pose(move, p) {
  const time = MOVES[move].time;
  world.move = move;
  world.heavy = move === 'skill' ? time * (1 - p) : 0;
  world.swing = move === 'skill' ? 0 : time * (1 - p);
  world.spin = move === 'whirl' ? whirlSpin(p * time) : (MOVES[move].spin || 0) * p * Math.PI * 2;
  const seconds = p * time;
  world.waveR = move === 'wulai' && seconds >= 1.85
    ? MOVES.wulai.waveMin + (MOVES.wulai.waveMax - MOVES.wulai.waveMin) * Math.min(1, (seconds - 1.85) / 0.55)
    : 0;
}

function rest() {
  world.move = '';
  world.swing = 0;
  world.heavy = 0;
  world.spin = 0;
  world.waveR = 0;
}

export default function MoveHold() {
  const run = useRef({ frames: 0, spec: null, dirty: true });

  useEffect(() => {
    const changed = () => {
      run.current.dirty = true;
    };
    // 控制台报错记在标题上，截图的人不用开控制台也能看到
    const errors = [];
    const report = console.error;
    const note = (text) => {
      errors.push(String(text).slice(0, 160));
      document.title = `定格 · ${errors.length} 个报错 · ${errors[0]}`;
    };
    console.error = (...args) => {
      // 带上是谁报的：调用栈里第一个项目内的文件
      const where = (new Error().stack || '').split('\n').find((line) => line.includes('/src/') && !line.includes('MoveHold')) || '';
      note(`${where.trim().split('/').slice(-2).join('/').slice(0, 50)} ${args.map((arg) => arg?.message || arg).join(' ')}`);
      report(...args);
    };
    const thrown = (event) => note(event.message);
    window.addEventListener('error', thrown);
    window.addEventListener('hashchange', changed);
    document.title = '定格 · 0 个报错';
    return () => {
      console.error = report;
      window.removeEventListener('error', thrown);
      window.removeEventListener('hashchange', changed);
      rest();
      world.paused = false;
    };
  }, []);

  useFrame(({ camera }) => {
    const now = run.current;
    now.frames += 1;
    if (now.frames < WAIT_FRAMES) return;
    if (now.dirty) {
      now.dirty = false;
      now.spec = readSpec();
      rest();
      for (const slot of impacts) slot.on = false;
      world.paused = !!now.spec;
      if (now.spec?.weapon) combat.weapon = now.spec.weapon;
      return;
    }
    const spec = now.spec;
    if (!spec) return;

    // 上一帧已经回到空手，这一帧直接摆到 p：各招特效看到的是"刚起手就过了落地点"，会照常触发
    pose(spec.move, spec.p);
    if (spec.age != null) {
      for (const slot of impacts) if (slot.on) slot.age = spec.age;
    }

    // 暂停时 Player 不动镜头，这里自己摆
    const angle = (world.yaw || 0) + Math.PI + spec.camYaw;
    const flat = Math.cos(spec.camPitch) * spec.camDist;
    camera.position.set(
      world.x + Math.sin(angle) * flat,
      world.y + 1 + Math.sin(spec.camPitch) * spec.camDist,
      world.z + Math.cos(angle) * flat,
    );
    camera.lookAt(world.x, world.y + 1, world.z);
  });

  return null;
}
