import { useGLTF, useTexture } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { SU7_CAR } from '../../../../config/assets';
import { SU7_DRACO_PATH } from '../../su7DracoLoader';
import { runWhenIdle } from '../../lib/runWhenIdle';
import DriverBust from '../../../lowpoly/person/DriverBust';
import { SU7_DRIVER_LOCAL, SU7_MESH_YAW } from './driverSeat';
import { replicaUpdateWheels } from './replicaCar';
import { bindSu7WheelModel, listSu7WheelSpinNodes } from './wheels';
import NitroFlame from '../../NitroFlame';
import { story } from '../../story/storyStore';
import { world } from '../../stores/combatStore';
import { drift } from '../../stores/driftStore';
import { guardFrame } from '../../debug/reportError';
import { setSu7PlacementMounted, vehicle } from '../runtime';

const isDriverActive = () => vehicle.inCar;

function Su7Car({ bodyColor = '#26d6e9' }) {
  // 第 2 参必须传本地路径字符串：传布尔 true 会让 drei 覆盖自定义 loader 并改用 gstatic 外网 CDN（时快时慢/卡死的根源）
  const gltf = useGLTF(SU7_CAR.gltf, SU7_DRACO_PATH, false);
  const aoMap = useTexture(SU7_CAR.bodyAo);
  // 司机半身像几何体量大：车身先就绪显示，半身像在 idle 里悄悄建好；之后常驻不随上下车卸载，避免每次按 F 重算几何
  const [bustReady, setBustReady] = useState(false);
  useEffect(() => {
    let alive = true;
    void runWhenIdle(() => { if (alive) setBustReady(true); }, { timeout: 700 });
    return () => { alive = false; };
  }, []);
  const carRoot = useRef();
  const bustWrap = useRef();
  /** replica `Car.wheelModel` */
  const wheelModel = useRef(null);
  const lastPose = useRef({ x: NaN, z: NaN, yaw: NaN, pitch: NaN, roll: NaN, gy: NaN, sink: NaN, scale: NaN });

  const scene = useMemo(() => gltf.scene.clone(true), [gltf]);

  useLayoutEffect(() => {
    aoMap.flipY = false;
    aoMap.colorSpace = THREE.LinearSRGBColorSpace;
    aoMap.minFilter = THREE.LinearMipmapLinearFilter;
    aoMap.magFilter = THREE.LinearFilter;
    aoMap.channel = 1;
    aoMap.needsUpdate = true;
  }, [aoMap]);

  useLayoutEffect(() => {
    const body = scene.getObjectByName('body');
    if (body?.isMesh) {
      const mat = body.material;
      if (mat?.isMeshStandardMaterial) mat.color.set(bodyColor);
    }
    scene.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.frustumCulled = true;
      obj.castShadow = true;
      obj.receiveShadow = true;
      const mat = obj.material;
      if (mat?.isMeshStandardMaterial && mat.aoMap !== aoMap) {
        mat.aoMap = aoMap;
        mat.needsUpdate = true;
      }
    });
  }, [scene, aoMap, bodyColor]);

  useLayoutEffect(() => {
    const hub = bindSu7WheelModel(scene);
    wheelModel.current = hub;
    vehicle.wheelHub = hub;
    vehicle.wheelSpinners = listSu7WheelSpinNodes(hub);
    vehicle.ready = true;
    setSu7PlacementMounted(true);
    return () => {
      vehicle.wheelHub = null;
      vehicle.wheelSpinners = [];
      vehicle.ready = false;
      setSu7PlacementMounted(false);
      wheelModel.current = null;
    };
  }, [scene]);

  useLayoutEffect(() => {
    const wrap = bustWrap.current;
    if (!wrap) return;
    const { x: lx, y: ly, z: lz, rotY } = SU7_DRIVER_LOCAL;
    wrap.position.set(lx, ly, lz);
    wrap.rotation.set(0, rotY, 0);
  }, [scene]);

  useFrame(guardFrame('vehicles/Su7Car', (_, dt) => {
    if (world.paused || story.talkId) return;
    if (vehicle == null) {
      throw new Error('vehicle runtime 未就绪');
    }
    const root = carRoot.current;
    if (root) {
      const { carX, carZ, carYaw, carPitch, carRoll, carGroundY, sink, scale } = vehicle;
      const lp = lastPose.current;
      if (
        lp.x !== carX || lp.z !== carZ || lp.yaw !== carYaw || lp.pitch !== carPitch || lp.roll !== carRoll
        || lp.gy !== carGroundY || lp.sink !== sink || lp.scale !== scale
      ) {
        const y = Number.isFinite(carGroundY) ? carGroundY : 0;
        root.position.set(carX, y, carZ);
        root.rotation.order = 'YXZ';
        root.rotation.set(carPitch || 0, carYaw, carRoll || 0);
        root.scale.setScalar(scale);
        lp.x = carX;
        lp.z = carZ;
        lp.yaw = carYaw;
        lp.pitch = carPitch;
        lp.roll = carRoll;
        lp.gy = carGroundY;
        lp.sink = sink;
        lp.scale = scale;
      }
    }
    if (vehicle.inCar && !bustReady) setBustReady(true); // 玩家抢在 idle 前上车时立即补挂司机
    if (bustWrap.current) bustWrap.current.visible = vehicle.inCar;

    // replica Car.update（Player 已先更新 driveSpeed）
    if (vehicle.inCar && wheelModel.current) {
      replicaUpdateWheels(wheelModel.current, vehicle.driveSpeed, dt);
    }
  }, 1));

  return (
    <group ref={carRoot}>
      <group rotation={[0, SU7_MESH_YAW, 0]}>
        <primitive object={scene} />
        <group ref={bustWrap} visible={false}>
          {bustReady ? <DriverBust poseRef={vehicle.poseRef} active={isDriverActive} /> : null}
        </group>
      </group>
      {/* 与 carRoot 对齐：+Z 车头，车尾 -Z 喷火（勿挂在 MESH_YAW 子树里，局部轴会拧 90°） */}
      <NitroFlame stateRef={drift} variant="car" />
    </group>
  );
}

export default memo(Su7Car);
