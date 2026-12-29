import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * 黄山步道两只小 Boss（玄甲天魁 titan / 赤鳞魇龙 wyrm）的外观升级：
 * - titan：玄铁金属重甲质感（提高 metalness、冷青微光）、右手 HandR 骨骼握持一把玄铁开山巨剑（带幽青刃纹）；
 * - wyrm：赤鳞熔岩鳞缝微光（emissive 走 baseEmissive，兼容 tickRigActor 每帧材质刷新）；
 * - 两者共用脚下煞气双环与环绕升腾火星组件 HuangshanBossAura（随 Boss 存活/死亡自动显隐）。
 *
 * 不改 GLB 文件本身（守住模型结构测试），所有自定义网格都写好 baseColor/baseEmissive 避免被 tickRigActor 洗成纯白。
 */

function tagMatForRig(mesh) {
  const m = mesh.material;
  mesh.castShadow = false;
  mesh.frustumCulled = false;
  if (!mesh.userData) mesh.userData = {};
  mesh.userData.baseColor = m.color ? m.color.clone() : new THREE.Color('#ffffff');
  mesh.userData.baseEmissive = m.emissive ? m.emissive.clone() : null;
  mesh.userData.baseTransparent = Boolean(m.transparent);
  mesh.userData.baseDepthWrite = m.depthWrite !== false;
}

/** 打造一把约 3.2m 长的玄铁开山重剑（柄在原点下侧，刃沿 +Y 伸出，柄尖在原点 0 方便对齐拳心）。 */
export function makeBossGreatsword() {
  const g = new THREE.Group();
  const bladeMat = new THREE.MeshStandardMaterial({ color: '#38424f', metalness: 0.86, roughness: 0.26 });
  const edgeMat = new THREE.MeshStandardMaterial({ color: '#78869a', metalness: 0.9, roughness: 0.2 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#9b7b3c', metalness: 0.78, roughness: 0.34 });
  const gripMat = new THREE.MeshStandardMaterial({ color: '#221a16', metalness: 0.2, roughness: 0.85 });
  const runeMat = new THREE.MeshBasicMaterial({ color: '#6eeeff', toneMapped: false });

  const add = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    tagMatForRig(m);
    g.add(m);
    return m;
  };

  // 握柄（向下）与尾铁
  add(new THREE.CylinderGeometry(0.055, 0.05, 0.56, 8), gripMat, 0, -0.28, 0);
  add(new THREE.SphereGeometry(0.075, 8, 6), goldMat, 0, -0.58, 0);
  // 宽十字护手（两端上翘护翼）
  const guard = add(new THREE.BoxGeometry(0.78, 0.09, 0.13), goldMat, 0, 0.03, 0);
  void guard;
  const wingL = add(new THREE.BoxGeometry(0.22, 0.07, 0.1), goldMat, -0.38, 0.1, 0);
  wingL.rotation.z = 0.45;
  const wingR = add(new THREE.BoxGeometry(0.22, 0.07, 0.1), goldMat, 0.38, 0.1, 0);
  wingR.rotation.z = -0.45;
  // 宽厚剑身与两侧亮刃
  add(new THREE.BoxGeometry(0.26, 1.9, 0.055), bladeMat, 0, 1.03, 0);
  add(new THREE.BoxGeometry(0.04, 1.9, 0.06), edgeMat, -0.13, 1.03, 0);
  add(new THREE.BoxGeometry(0.04, 1.9, 0.06), edgeMat, 0.13, 1.03, 0);
  // 剑脊幽青发光血槽
  add(new THREE.BoxGeometry(0.035, 1.7, 0.062), runeMat, 0, 1.05, 0);
  // 斜锋剑尖（四棱锥）
  const tip = add(new THREE.ConeGeometry(0.19, 0.52, 4), edgeMat, 0, 2.24, 0);
  tip.rotation.y = Math.PI / 4;
  tip.scale.set(1, 1, 0.22);
  return g;
}

/** 找骨骼：兼容 Three GLTFLoader 清理点号后的名字（Hand.R -> HandR）。 */
function findBone(root, candidates) {
  for (const n of candidates) {
    const f = root.getObjectByName(n);
    if (f) return f;
  }
  return null;
}

export function attachBossSkinAndWeapon(actor, kind) {
  if (!actor?.root) return;
  if (kind !== 'titan' && kind !== 'wyrm') return;
  if (actor.root.userData.__hsEnhanced) return;
  actor.root.userData.__hsEnhanced = true;

  actor.root.updateMatrixWorld(true);

  actor.root.traverse((node) => {
    if (!node.isMesh && !node.isSkinnedMesh) return;
    if (!node.material || node.userData.__hsOwnWeapon) return;
    const mats = Array.isArray(node.material) ? node.material : [node.material];
    mats.forEach((m) => {
      if (kind === 'titan') {
        m.metalness = 0.58;
        m.roughness = 0.38;
        m.emissiveIntensity = 0.5;
      } else {
        m.metalness = 0.28;
        m.roughness = 0.48;
        m.emissiveIntensity = 0.42;
      }
      m.needsUpdate = true;
    });
    if (kind === 'titan') {
      const c = new THREE.Color('#d6e2ee');
      node.material.color?.copy(c);
      if (Array.isArray(node.material)) node.material.forEach((mm) => mm.color?.copy(c));
      node.userData.baseColor = c.clone();
      const em = new THREE.Color('#0d3242');
      node.material.emissive?.copy(em);
      node.userData.baseEmissive = em.clone();
    } else {
      const em = new THREE.Color('#8a1808');
      if (node.material.emissive) node.material.emissive.copy(em);
      node.userData.baseEmissive = em.clone();
    }
  });

  if (kind === 'titan') {
    const hand = findBone(actor.root, ['HandR', 'Hand.R', 'Hand_R']) || findBone(actor.root, ['HandL', 'Hand.L']);
    if (hand) {
      const sword = makeBossGreatsword();
      sword.traverse((o) => { o.userData.__hsOwnWeapon = true; if (o.isMesh) tagMatForRig(o); });
      // 计算手骨当前世界缩放（含外层 spec.scale 与骨骼缩放），补偿后让巨剑世界长度就是设计米数（约 2.8m 总长）
      const ws = new THREE.Vector3(1, 1, 1);
      hand.getWorldScale(ws);
      const inv = 1 / Math.max(0.001, ws.y);
      sword.scale.setScalar(inv);
      // 沿拳头前方/外侧伸出：按骨骼局部朝向预置角度（实机截图校准）
      sword.position.set(0, 0, 0);
      sword.rotation.set(0, 0, 0); // 剑刃沿手骨局部 +Y 延长线伸出，像真正握持长剑
      hand.add(sword);
    }
  }
}

/** Boss 脚下煞气双环 + 环绕升腾火星（scale 用于抵消外层 group 的 spec.scale 缩放，子元素直接按世界米数建模）。 */
export function HuangshanBossAura({ kind, scale = 1 }) {
  const ringA = useRef();
  const ringB = useRef();
  const motes = useRef();
  const inv = 1 / Math.max(0.01, scale);
  const color = kind === 'titan' ? '#ff7a3c' : '#ff2e22';
  const moteColor = kind === 'titan' ? '#ff9a4c' : '#ff3b28';

  const seeds = useMemo(() => Array.from({ length: 16 }, (_, i) => ({
    ang: (i / 16) * Math.PI * 2,
    r: 1.5 + (i % 4) * 0.35,
    speed: 0.45 + (i % 5) * 0.12,
    phase: (i * 0.21) % 1,
  })), []);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (ringA.current) ringA.current.rotation.z = t * 0.55;
    if (ringB.current) ringB.current.rotation.z = -t * 0.35;
    if (motes.current) {
      motes.current.children.forEach((m, i) => {
        const s = seeds[i];
        const life = (t * s.speed + s.phase) % 1;
        const a = s.ang + t * 0.7;
        m.position.set(Math.cos(a) * s.r, 0.15 + life * 4.2, Math.sin(a) * s.r);
        const k = Math.sin(life * Math.PI) * 0.09;
        m.scale.setScalar(Math.max(0.001, k));
      });
    }
  });

  return (
    <group scale={inv} position={[0, 0.06 * inv, 0]}>
      <mesh ref={ringA} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
        <ringGeometry args={[2.35, 2.52, 40]} />
        <meshBasicMaterial color={color} transparent opacity={0.55} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh ref={ringB} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} renderOrder={3}>
        <ringGeometry args={[1.65, 1.76, 32]} />
        <meshBasicMaterial color={color} transparent opacity={0.35} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
      </mesh>
      <group ref={motes}>
        {seeds.map((_, i) => (
          <mesh key={i} renderOrder={3}>
            <sphereGeometry args={[1, 6, 5]} />
            <meshBasicMaterial color={moteColor} toneMapped={false} />
          </mesh>
        ))}
      </group>
    </group>
  );
}
