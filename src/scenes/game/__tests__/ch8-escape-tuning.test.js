import fs from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import * as SL from '../maps/ch8-steps/layout';
import {
  ESCAPE_DEFAULTS, escape, configureBloodseaEscape,
  startBloodseaEscape, stopBloodseaEscape, tickBloodseaEscape, completeBloodseaEscape,
} from '../story/bloodseaEscape';

function pointAtS(route, cum, s, out) {
  const total = cum[cum.length - 1];
  const cs = Math.max(0, Math.min(total, s));
  for (let i = 0; i < route.length - 1; i++) {
    if (cs >= cum[i] && cs <= cum[i + 1]) {
      const seg = cum[i + 1] - cum[i] || 1;
      const t = (cs - cum[i]) / seg;
      out.x = route[i][0] + (route[i + 1][0] - route[i][0]) * t;
      out.z = route[i][1] + (route[i + 1][1] - route[i][1]) * t;
      return out;
    }
  }
  out.x = route[route.length - 1][0];
  out.z = route[route.length - 1][1];
  return out;
}

describe('第八章血潮逃亡体验调优契约（血潮减速、SU7急弯不误判、顶部倒计时、直接上车与重生清漂移）', () => {
  afterEach(() => stopBloodseaEscape());

  it('血潮速度已放慢且开局缓冲加大：步行仍会被追上有压迫，SU7 高速切弯不卡里程不被隔空吞没', () => {
    expect(ESCAPE_DEFAULTS.floodSpeed).toBeLessThan(4.6);
    expect(ESCAPE_DEFAULTS.floodSpeed).toBeGreaterThan(2.8); // 2.8 m/s 慢走仍会追上
    expect(ESCAPE_DEFAULTS.floodSpeed).toBeLessThanOrEqual(3.8); // 比旧版 4.6 明显放慢
    expect(ESCAPE_DEFAULTS.initialGap).toBeGreaterThanOrEqual(30);

    configureBloodseaEscape(SL.ROUTE, SL.ROUTE_CUM_LEN, SL.ROUTE_TOTAL_LEN);

    // 慢走 2.8 m/s 仍会被追上重跑（保留紧迫感）
    let walkFails = 0;
    startBloodseaEscape({ totalTime: 145, onFail: () => { walkFails++; } });
    const p = { x: 0, z: 0 };
    for (let t = 0; t < 60 && walkFails === 0; t += 0.05) {
      pointAtS(SL.ROUTE, SL.ROUTE_CUM_LEN, 2.8 * t, p);
      tickBloodseaEscape(0.05, { playerX: p.x, playerZ: p.z, paused: false });
    }
    expect(walkFails).toBeGreaterThanOrEqual(1);

    // SU7 实车级模拟：22 m/s 沿之字山路行驶，但在折返处往圆台外侧偏移 3m（模拟真实过弯不走中线），全程不被误吞
    configureBloodseaEscape(SL.ROUTE, SL.ROUTE_CUM_LEN, SL.ROUTE_TOTAL_LEN);
    let carFails = 0;
    startBloodseaEscape({ totalTime: 145, onFail: () => { carFails++; } });
    let reached = false;
    for (let t = 0; t < 60; t += 0.05) {
      const s = Math.min(SL.ROUTE_TOTAL_LEN, 22 * t);
      pointAtS(SL.ROUTE, SL.ROUTE_CUM_LEN, s, p);
      // 给玩家加横向偏移模拟过弯走线偏离中线（旧版 ±8m 窗口/16.5m/s 限速下会卡里程）
      const lateral = 3.2 * Math.sin(t * 0.7);
      tickBloodseaEscape(0.05, { playerX: p.x + lateral, playerZ: p.z + lateral * 0.5, paused: false });
      if (escape.playerS >= SL.ROUTE_TOTAL_LEN - 20) { reached = true; break; }
    }
    expect(carFails).toBe(0);
    expect(reached).toBe(true);
    expect(completeBloodseaEscape()).toBeTruthy();
  });

  it('EscapeDirector：不再提供「召唤 SU7」热点，靠近车给「上车」交互并直接 enterSu7；失败重生清零漂移与残留输入', () => {
    const src = fs.readFileSync('src/scenes/game/maps/ch8-steps/EscapeDirector.jsx', 'utf8');
    expect(src).not.toContain('id: \'ch8CallCar\'');
    expect(src).not.toContain('召唤 SU7 到身边');
    expect(src).toContain("id: 'ch8BoardCar'");
    expect(src).toContain('enterSu7(s)');
    expect(src).toContain('distToCarCenter(world.x, world.z) <= CAR_INTERACT_DIST');
    // 重生清漂移/氮气/速度/移动端残留按住
    expect(src).toContain('s.steer = 0');
    expect(src).toContain('drift.boost = 0');
    expect(src).toContain('drift.sliding = false');
    expect(src).toContain('vehicle.driveSpeed = 0');
    expect(src).toContain('releaseMobileHolds()');
    expect(src).toContain('cancelMouseAuto(s.mouseAuto)');
  });

  it('移动端「上车」按钮位置高于底部交互提示条且 z-index 更高，不会被提示条盖住点不到', () => {
    const css = fs.readFileSync('src/scenes/game/ui/gameUi.css', 'utf8');
    const i = css.indexOf('.mobile-enter-center.mobile-enter-btn {');
    expect(i).toBeGreaterThan(-1);
    const block = css.slice(i, i + 520);
    expect(block).toContain('bottom: calc(20% + 50px');
    expect(block).toContain('z-index: 45');
  });

  it('真实调用 resetToStart：漂移中重生后车速/舵量/氮气/移动端残留按住键全部清零并回到起点广场', async () => {
    const THREE = await import('three');
    const { getPlayerState } = await import('../stores/gameSession');
    const { vehicle } = await import('../vehicles/runtime');
    const { drift } = await import('../stores/driftStore');
    const { mobileKeys } = await import('../mobile/mobileInputStore');
    const { resetToStart } = await import('../maps/ch8-steps/EscapeDirector.jsx');

    const fakeS = {
      pos: new THREE.Vector3(20, 5, -10), vel: new THREE.Vector3(15, 2, -9), knock: new THREE.Vector3(3, 0, 1),
      steer: -1, lunged: true, charging: true, charge: 0.8, wantJump: true, vy: 5, air: true, yaw: 1.2, mouseAuto: { target: { x: 0, z: 0 } },
    };
    getPlayerState(() => fakeS);
    vehicle.inCar = true;
    vehicle.driveSpeed = 19;
    drift.boost = 2.4;
    drift.sliding = true;
    drift.speed = 19;
    drift.dist = 12;
    mobileKeys.add('ShiftLeft');
    mobileKeys.add('KeyW');

    let moved = null;
    resetToStart({ moveCh8Player: (x, z) => { moved = [x, z]; } });

    expect(vehicle.inCar).toBe(false);
    expect(vehicle.driveSpeed).toBe(0);
    expect(fakeS.steer).toBe(0);
    expect(fakeS.vel.length()).toBe(0);
    expect(fakeS.knock.length()).toBe(0);
    expect(fakeS.lunged).toBe(false);
    expect(fakeS.charging).toBe(false);
    expect(fakeS.mouseAuto.target).toBeNull();
    expect(drift.boost).toBe(0);
    expect(drift.sliding).toBe(false);
    expect(mobileKeys.size).toBe(0);
    expect(moved).toEqual([SL.START_PLAZA.x, SL.START_PLAZA.z]);

    getPlayerState(() => null);
  });

  it('BloodseaHud 在退路图 ch8-steps 也激活读取 esc 倒计时，顶部显示血潮撤离倒计时', () => {
    const hud = fs.readFileSync('src/scenes/game/story/BloodseaHud.jsx', 'utf8');
    expect(hud).toContain("mapId === 'ch8-steps'");
    expect(hud).toContain('血潮撤离倒计时');
    expect(hud).toContain('view.esc && view.esc.on');
  });
});
