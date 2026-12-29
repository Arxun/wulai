import * as THREE from 'three';

/**
 * 建筑遮挡「点阵透视窗」（shader 屏幕空间 discard 镂空）——纯数学与材质工具，不依赖 React。
 *
 * 独立实现（视空间成像平行平面胶囊投影）：
 * - 在相机视空间里，成像平面是 z = 常数（单位就是米）。把片元沿其像素射线投射到主角所在深度平面
 *   scZ = -heroDepth，再做「二维身体竖胶囊」距离（脚底上 0.30m ~ 1.62m 线段）。
 * - 这样不论遮挡物离镜头 0.8m 还是离主角 0.5m，只要在屏幕上挡住人物，它投到主角平面的坐标就同样近：
 *   0.38m 实心核内 100% 挖穿露出完整人物，0.38~0.82m 外圈羽化柔和过渡。
 * - 深度留边：只挖在相机与主角之间（离镜头 0.2m 内与主角前 0.22m 内不挖）。主角身后墙体/远山/天空深度比主角远
 *   直接不挖；叠加与俯仰角无关的离地高度门（离地 0.08~0.42m 渐入，地板离地 0 恒为 0，任何角度都不挖地面）。
 * - 剔除阈值只用屏幕像素坐标哈希（不含时间项）：多层屋檐重叠挖出的像素集合完全一致，不闪、无透明排序问题。
 * - 立牌（transparent 或 alphaTest）与蒙皮网格、renderOrder>=2 覆盖字图、半透明特效全部排除。
 */

/** 遮挡透视的透明程度上限（20%：只透掉 20% 点阵像素，墙体保留 80% 质感，不再全挖空） */
export const SIGHT_CUT_TRANSPARENCY = 0.2;

export const SIGHT_CUT_SPEC = Object.freeze({
  bodyLowLift: 0.3,
  bodyHighLift: 1.62,
  coreR: 0.38,
  outerR: 0.82,
});

const STORAGE_KEY = 'wulai.sightCutout.v1';

let sightEnabledCache = null; // 内存缓存：每帧读布尔而非 localStorage，避免 WebView 每帧原生 IPC 开销

export function getSightCutoutEnabled() {
  if (sightEnabledCache != null) return sightEnabledCache;
  try {
    const v = globalThis.localStorage?.getItem(STORAGE_KEY);
    sightEnabledCache = v !== '0';
  } catch {
    sightEnabledCache = true;
  }
  return sightEnabledCache;
}

export function setSightCutoutEnabled(on) {
  sightEnabledCache = Boolean(on);
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, sightEnabledCache ? '1' : '0');
  } catch {
    // 隐私模式禁用存储时内存缓存依然即时生效
  }
}

function smoothstep01(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/**
 * 把身体下/上两端点的视空间坐标投影到主角深度平面（z = -heroDepth）的二维坐标。
 * 组件每帧与单元测试共用同一个函数，保证与 GLSL 使用的线段完全一致。
 */
export function projectBodySegToDepth(vLow, vHigh, heroDepth) {
  const kl = heroDepth / Math.max(-vLow.z, 0.05);
  const kh = heroDepth / Math.max(-vHigh.z, 0.05);
  return {
    ax: vLow.x * kl, ay: vLow.y * kl,
    bx: vHigh.x * kh, by: vHigh.y * kh,
  };
}

/**
 * 与片元 GLSL 逐行同构的纯函数：
 * @param vPoint 片元视空间坐标 { x, y, z }（z 为负，相机在原点朝 -Z 看）
 * @param heroDepth 主角深度（正数米 = -脚底视空间 z）
 * @param seg2D projectBodySegToDepth 的结果 { ax, ay, bx, by }
 * @param hAboveFeet 片元相对主角脚底的世界高度差（米，地面为 0）
 */
export function sightCorridorFade(vPoint, heroDepth, seg2D, hAboveFeet = 1) {
  const scZ = -vPoint.z;
  if (heroDepth <= 0.5 || scZ <= 0.05) return 0;
  const floorMask = smoothstep01(0.08, 0.42, hAboveFeet);
  if (floorMask <= 0.001) return 0;
  const depthMask = floorMask * smoothstep01(0.2, 0.7, scZ)
    * (1 - smoothstep01(Math.max(0.3, heroDepth - 0.55), Math.max(0.4, heroDepth - 0.22), scZ));
  if (depthMask <= 0.001) return 0;

  const k = heroDepth / scZ;
  const px = vPoint.x * k;
  const py = vPoint.y * k;
  const abx = seg2D.bx - seg2D.ax;
  const aby = seg2D.by - seg2D.ay;
  const denom = Math.max(abx * abx + aby * aby, 0.0001);
  const t = Math.max(0, Math.min(1, ((px - seg2D.ax) * abx + (py - seg2D.ay) * aby) / denom));
  const dx = px - (seg2D.ax + abx * t);
  const dy = py - (seg2D.ay + aby * t);
  const d = Math.hypot(dx, dy);
  return (1 - smoothstep01(SIGHT_CUT_SPEC.coreR, SIGHT_CUT_SPEC.outerR, d)) * depthMask;
}

/** 材质筛选：Standard/Lambert 与不透明整块木牌贴图（Basic）可入；立牌与镂空/半透明/假透明层一律拦截 */
export function isSightCutoutMaterial(mat) {
  if (!mat || Array.isArray(mat)) return false;
  const okKind = mat.isMeshStandardMaterial || mat.isMeshLambertMaterial || mat.isMeshBasicMaterial;
  if (!okKind) return false;
  if (mat.transparent) return false;
  if ((mat.alphaTest || 0) > 0) return false;
  if (mat.depthWrite === false || mat.visible === false) return false;
  return true;
}

/** 网格筛选：排除蒙皮、隐藏、特殊超高浮层（renderOrder>=10）与 userData.noSightCut 豁免网格。
 * 注意不透明实体木牌 TextAtlasBatch 的 renderOrder=2 不拦——它画的是木牌底色+字的一整块面，应跟身后摊棚一起挖穿，不能留悬浮牌。
 * 真正的薄纱/光晕/地影/立牌已由材质的 transparent / alphaTest / depthWrite 条件拦截。 */
export function isSightCutoutMesh(obj) {
  if (!obj || !obj.isMesh || obj.isSkinnedMesh) return false;
  if (obj.visible === false) return false;
  if ((obj.renderOrder || 0) >= 10) return false;
  if (obj.userData && obj.userData.noSightCut) return false;
  return isSightCutoutMaterial(obj.material);
}

export function createSightCutoutUniforms() {
  return {
    uSightHero: { value: new THREE.Vector4(0, 0, 1, 0) }, // x = 脚底在 upView 上的投影基准, z = 主角深度（正米数），w = 强度 0..1
    uSightSeg: { value: new THREE.Vector4(0, 0, 0, 1) },  // 身体下上端点投到主角深度平面的二维坐标
    uSightUp: { value: new THREE.Vector3(0, 1, 0) },      // 世界 +Y 在视空间中的单位方向
  };
}

const VERTEX_DECL = 'varying vec3 vSightView;\n';
const VERTEX_BODY = '#include <project_vertex>\n  vSightView = mvPosition.xyz;';

const FRAGMENT_DECL = /* glsl */ `varying vec3 vSightView;
uniform vec4 uSightHero;
uniform vec4 uSightSeg;
uniform vec3 uSightUp;
`;

const FRAGMENT_CUT = /* glsl */ `#include <clipping_planes_fragment>
if (uSightHero.w > 0.001) {
  float scHeroZ = uSightHero.z;
  float scZ = -vSightView.z;
  float scFloorMask = smoothstep(0.08, 0.42, dot(vSightView, uSightUp) - uSightHero.x);
  if (scHeroZ > 0.5 && scZ > 0.05 && scFloorMask > 0.001) {
    float scDepthMask = scFloorMask * smoothstep(0.2, 0.7, scZ) * (1.0 - smoothstep(max(0.3, scHeroZ - 0.55), max(0.4, scHeroZ - 0.22), scZ));
    if (scDepthMask > 0.001) {
      vec2 scP = vSightView.xy * (scHeroZ / scZ);
      vec2 scAB = uSightSeg.zw - uSightSeg.xy;
      float scT = clamp(dot(scP - uSightSeg.xy, scAB) / max(dot(scAB, scAB), 0.0001), 0.0, 1.0);
      float scD = length(scP - (uSightSeg.xy + scAB * scT));
      float scFade = (1.0 - smoothstep(0.38, 0.82, scD)) * scDepthMask * uSightHero.w;
      // 4x4 Bayer 有序点阵（非随机噪点）：屏幕固定网格不随时间沸腾，均匀透出 3/16≈20% 像素
      vec2 scP2 = floor(mod(gl_FragCoord.xy, 2.0));
      vec2 scQ2 = floor(mod(floor(gl_FragCoord.xy * 0.5), 2.0));
      float scB0 = 2.0 * scP2.x + 3.0 * scP2.y - 4.0 * scP2.x * scP2.y;
      float scB1 = 2.0 * scQ2.x + 3.0 * scQ2.y - 4.0 * scQ2.x * scQ2.y;
      float scGrain = (4.0 * scB1 + scB0 + 0.5) / 16.0;
      float scCutAlpha = scFade * 0.2; // 用户拍板：遮罩透明程度只要 20%（只透 20% 像素，不再全透明挖穿）
      if (scCutAlpha > 0.001 && scGrain < scCutAlpha) discard;
    }
  }
}`;

/**
 * 给单个网格挂上透视材质克隆（不污染任何共享原材质）。返回还原函数。
 */
export function attachSightCutout(mesh, uniforms) {
  if (!isSightCutoutMesh(mesh) || mesh.userData?.sightCutCloned) return null;
  const origMat = mesh.material;
  const cloned = origMat.clone();
  const origCompile = origMat.onBeforeCompile;
  const origCacheKey = origMat.customProgramCacheKey();

  cloned.onBeforeCompile = function onSightCutCompile(shader, renderer) {
    if (typeof origCompile === 'function') origCompile.call(this, shader, renderer);
    if (!shader.vertexShader.includes('#include <project_vertex>') || !shader.fragmentShader.includes('#include <clipping_planes_fragment>')) {
      return;
    }
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = VERTEX_DECL + shader.vertexShader.replace('#include <project_vertex>', VERTEX_BODY);
    shader.fragmentShader = FRAGMENT_DECL + shader.fragmentShader.replace('#include <clipping_planes_fragment>', FRAGMENT_CUT);
  };
  cloned.customProgramCacheKey = () => `${origCacheKey}|wulai-sight-cut-v1|alpha20`;

  mesh.material = cloned;
  mesh.userData.sightCutCloned = true;

  return () => {
    if (mesh.material === cloned) mesh.material = origMat;
    cloned.dispose();
    if (mesh.userData) delete mesh.userData.sightCutCloned;
  };
}
