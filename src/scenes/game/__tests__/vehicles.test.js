import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { GAME_PERF } from '../config/perf';
import { loadMap, setMapId } from '../maps/registry';
import { HALF, MAP_SIZE, SPAWN, groundMeshHeight, terrainHeight } from '../maps/huangshan/heightfield';
import { resolveDriveBlockers, resolvePlayerObstacles, SU7_SPAWN } from '../maps/huangshan/obstacles';
import { getHuangshanProps } from '../maps/huangshan/props';
import { grantSu7, resetRide } from '../story/ride';
import { combat } from '../stores/combatStore';
import {
  VEHICLE_DEFS,
  DEFAULT_VEHICLE_ID,
  CAR_INTERACT_DIST,
  activeVehicleSpeedMult,
  parkVehicleOnMap,
  summonVehicleBeside,
  summonVehicleForPlayer,
  vehicle,
} from '../vehicles';
import { carPoseGap, fitCarToGround } from '../vehicles/carGround';
import { SU7_VEHICLE } from '../vehicles/su7/def';
import {
  bindSu7WheelModel,
  getSu7WheelHub,
  setupSu7WheelSpinners,
  updateSu7Wheels,
} from '../vehicles/su7/wheels';

describe('载具模块 vehicles/', () => {
  it('SU7 在注册表且移速倍率正确', () => {
    expect(VEHICLE_DEFS.su7).toBe(SU7_VEHICLE);
    expect(VEHICLE_DEFS[DEFAULT_VEHICLE_ID].speedMult).toBe(2);
  });

  it('activeVehicleSpeedMult 跟随 vehicleId', () => {
    const prev = vehicle.vehicleId;
    vehicle.vehicleId = 'su7';
    expect(activeVehicleSpeedMult()).toBe(2);
    vehicle.vehicleId = prev;
  });

  it('bindSu7WheelModel + updateSu7Wheels 对齐 replica Car 轮子逻辑', () => {
    const root = new THREE.Group();
    const hub = new THREE.Group();
    hub.name = 'Wheel';
    root.add(hub);
    const a = new THREE.Group();
    a.name = 'Wheel.001';
    a.position.set(1.5, 0.36, 0);
    const b = new THREE.Group();
    b.name = 'Wheel.002';
    b.position.set(-1.5, 0.36, 0);
    hub.add(a, b);
    const wheelModel = bindSu7WheelModel(root);
    expect(wheelModel).toBe(getSu7WheelHub(root));
    const spinners = setupSu7WheelSpinners(root);
    expect(spinners).toHaveLength(2);
    expect(a.visible).toBe(true);
    expect(b.visible).toBe(true);
    for (const w of spinners) {
      expect(w.visible).toBe(true);
      expect(w.position.z).toBe(0);
    }
    const rz0 = spinners[0].rotation.z;
    updateSu7Wheels(wheelModel, 5, 1 / 60);
    expect(spinners[0].rotation.z).not.toBe(rz0);
  });

  it('车停在哪由地图给：进黄山步道就把车挪到它的停车位', async () => {
    await loadMap('huangshan');
    expect(parkVehicleOnMap()).toBe(true);
    expect(vehicle.carX).toBe(SU7_SPAWN.x);
    expect(vehicle.carZ).toBe(SU7_SPAWN.z);
    expect(vehicle.carYaw).toBe(SU7_SPAWN.rotationY);
  });

  it('召唤把车放到主驾侧，人在车外且够得着上车', () => {
    const prev = {
      ready: vehicle.ready,
      inCar: vehicle.inCar,
      carX: vehicle.carX,
      carZ: vehicle.carZ,
      carYaw: vehicle.carYaw,
      driveSpeed: vehicle.driveSpeed,
      near: vehicle.near,
    };
    vehicle.ready = true;
    vehicle.inCar = false;
    const px = 12;
    const pz = -8;
    const yaw = 0.6;
    const side = SU7_SPAWN.halfWidth * SU7_SPAWN.scale + 0.75;
    expect(summonVehicleBeside(px, pz, yaw)).toBe(true);
    expect(vehicle.carX).toBeCloseTo(px + Math.cos(yaw) * side, 5);
    expect(vehicle.carZ).toBeCloseTo(pz - Math.sin(yaw) * side, 5);
    expect(vehicle.carYaw).toBe(yaw);
    const dist = Math.hypot(vehicle.carX - px, vehicle.carZ - pz);
    expect(dist).toBeLessThanOrEqual(CAR_INTERACT_DIST);
    expect(resolvePlayerObstacles(px, pz, {
      car: { carX: vehicle.carX, carZ: vehicle.carZ, carYaw: vehicle.carYaw },
    }).hit).toBe(false);
    expect(vehicle.near).toBe(true);

    const edge = HALF - 5;
    expect(summonVehicleBeside(edge, edge, Math.PI / 4)).toBe(true);
    expect(Math.abs(vehicle.carX)).toBeLessThanOrEqual(edge);
    expect(Math.abs(vehicle.carZ)).toBeLessThanOrEqual(edge);
    expect(Math.hypot(vehicle.carX - edge, vehicle.carZ - edge)).toBeLessThanOrEqual(CAR_INTERACT_DIST);

    vehicle.inCar = true;
    const parked = vehicle.carX;
    expect(summonVehicleBeside(0, 0, 0)).toBe(false);
    expect(vehicle.carX).toBe(parked);
    vehicle.ready = false;
    vehicle.inCar = false;
    expect(summonVehicleBeside(0, 0, 0)).toBe(false);
    const parkedUnready = vehicle.carX;
    combat.dead = false;
    expect(summonVehicleForPlayer(0, 0, 0)).toBe(false);
    expect(combat.toast).toBe('还没有这辆车');
    grantSu7();
    setMapId('huangshan');
    expect(summonVehicleForPlayer(0, 0, 0)).toBe(false);
    expect(vehicle.carX).toBe(parkedUnready);
    expect(combat.toast).toBe('载具加载中');
    resetRide();
    setMapId('banshan');

    Object.assign(vehicle, prev);
  });

  it('sm_car.gltf 保留 Wheel 组层级（压缩不能 flatten/join）', () => {
    const gltf = JSON.parse(readFileSync(new URL('../../../../public/models/su7/sm_car.gltf', import.meta.url), 'utf8'));
    const hub = gltf.nodes.find((n) => n.name === 'Wheel');
    expect(hub).toBeTruthy();
    const kids = (hub.children || []).map((i) => gltf.nodes[i].name);
    expect(kids.filter((n) => /^Wheel\./.test(n)).length).toBeGreaterThanOrEqual(2);
  });
});

describe('碰撞 obstacles', () => {
  it('出生点不在 SU7 OBB 内', () => {
    const r = resolvePlayerObstacles(SPAWN[0], SPAWN[1], {
      car: { carX: vehicle.carX, carZ: vehicle.carZ, carYaw: vehicle.carYaw },
    });
    expect(r.hit).toBe(false);
  });

  it('ignoreSu7 时不做车身分离', () => {
    const inside = resolvePlayerObstacles(vehicle.carX, vehicle.carZ, { ignoreSu7: true });
    expect(inside.hit).toBe(false);
  });

  it('贴近车心会被推出', () => {
    const r = resolvePlayerObstacles(vehicle.carX, vehicle.carZ, {
      car: { carX: vehicle.carX, carZ: vehicle.carZ, carYaw: vehicle.carYaw },
    });
    expect(r.hit).toBe(true);
    expect(Math.hypot(r.x - vehicle.carX, r.z - vehicle.carZ)).toBeGreaterThan(0.01);
  });

  it('山路上开车不会被树挡住，开进巨石会被顶出来', () => {
    expect(resolveDriveBlockers(SPAWN[0], SPAWN[1], 0.4).hit).toBe(false);
    const yaw = Math.atan2(16, -16);
    expect(resolveDriveBlockers(-6, 18, yaw).hit).toBe(false);
    const rock = getHuangshanProps().boulder[0];
    const hit = resolveDriveBlockers(rock.x, rock.z, 0);
    expect(hit.hit).toBe(true);
    expect(Math.hypot(hit.x - rock.x, hit.z - rock.z)).toBeGreaterThan(0.5);
  });
});

describe('开车贴地 carGround', () => {
  beforeAll(async () => {
    // 贴地读的是「当前这张图」的地面，测试要先把这张图进进来
    await loadMap('huangshan');
  });

  it('平地上几乎不倾斜，高度仍贴着地面', () => {
    const pose = fitCarToGround(SPAWN[0], SPAWN[1], 0.2, 1, 0.06);
    expect(Math.abs(pose.pitch)).toBeLessThan(0.08);
    expect(Math.abs(pose.roll)).toBeLessThan(0.08);
    expect(pose.y).toBeCloseTo(terrainHeight(SPAWN[0], SPAWN[1]) - 0.06, 1);
  });

  it('陡坡上车身跟着坡抬，采样点不会埋进山里', () => {
    let best = null;
    let bestDrop = 0;
    for (let x = -72; x <= 72; x += 12) {
      for (let z = -72; z <= 72; z += 12) {
        const north = terrainHeight(x, z + 2.2);
        const south = terrainHeight(x, z - 2.2);
        const drop = Math.abs(north - south);
        if (drop > bestDrop) {
          bestDrop = drop;
          best = { x, z, yaw: north >= south ? 0 : Math.PI };
        }
      }
    }
    expect(bestDrop).toBeGreaterThan(0.6);
    const pose = fitCarToGround(best.x, best.z, best.yaw, 1, 0.06);
    expect(Math.abs(pose.pitch)).toBeGreaterThan(0.04);
    expect(carPoseGap(best.x, best.z, best.yaw, pose, 1)).toBeGreaterThan(-0.1);
  });

  it('格子内部高度落在可见三角面上', () => {
    const seg = GAME_PERF.terrainSegments;
    const cell = MAP_SIZE / seg;
    const g = new THREE.PlaneGeometry(MAP_SIZE, MAP_SIZE, seg, seg);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    const index = g.index.array;
    for (let i = 0; i < pos.count; i++) pos.setY(i, terrainHeight(pos.getX(i), pos.getZ(i)));
    const x = -HALF + (40 + 0.37) * cell;
    const z = -HALF + (20 + 0.22) * cell;
    let onMesh = null;
    for (let t = 0; t < index.length; t += 3) {
      const ia = index[t];
      const ib = index[t + 1];
      const ic = index[t + 2];
      const ax = pos.getX(ia);
      const az = pos.getZ(ia);
      const bx = pos.getX(ib);
      const bz = pos.getZ(ib);
      const cx = pos.getX(ic);
      const cz = pos.getZ(ic);
      const den = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / den;
      const v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / den;
      const w = 1 - u - v;
      if (u >= -1e-4 && v >= -1e-4 && w >= -1e-4) {
        onMesh = u * pos.getY(ia) + v * pos.getY(ib) + w * pos.getY(ic);
        break;
      }
    }
    expect(onMesh).not.toBeNull();
    expect(groundMeshHeight(x, z)).toBeCloseTo(onMesh, 4);
    g.dispose();
  });
});
