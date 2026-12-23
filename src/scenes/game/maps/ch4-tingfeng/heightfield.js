import { normalFrom } from '../normal';
import { gridAxis, makeDeck, smoothstep } from '../kit/terrain';
import { dropOffPad, dropToCloud, makePathX, ridgeTop, riseCliff, spineHeight } from '../kit/ridge';

/**
 * 断碑岭·听风台。仍是山脊：左云海、右峭壁。
 * 中段一道深涧，只从木桥过去。听风台从脊上伸向云海，三面落下。
 */
export const MAP_SIZE = 200;
export const HALF = MAP_SIZE / 2;
export const BORDER_OUT = 26;
export const SPAWN = [0, 88];
export const SPAWN_YAW = 0;
export const SPAWN_PITCH = 0.26;
export const SPAWN_DIST = 7.2;
export const CLOUD_Y = 9.4;
export const RAVINE_Z = 10;
export const RAVINE_HALF = 5.8;
export const RAVINE_LIP = 7.5;

export const pathX = makePathX({ half: HALF, amp: 4.8, freq: 0.04, phase: 1.05, drift: 2.2 });

export function pathDist(x, z) {
  return Math.abs(x - pathX(z));
}

export function signedPath(x, z) {
  return x - pathX(z);
}

const LEFT_LIP = 6.3;
const RIGHT_LIP = 8.4;
export const DECK = { x: -11.6, z: -38, r: 8.4 };

export const BRIDGE = makeDeck({
  x: pathX(RAVINE_Z),
  z: RAVINE_Z,
  yaw: Math.PI / 2,
  length: 16.8,
  width: 2.7,
});

const GULLY_A = [-1.2, -19.4];
const GULLY_B = [-10.4, -32.8];
const GULLY_LEN = Math.hypot(GULLY_B[0] - GULLY_A[0], GULLY_B[1] - GULLY_A[1]);

/** 听风台前的沟。人只从桥上过，不走沟底。 */
export const GULLY_BRIDGE = makeDeck({
  x: (GULLY_A[0] + GULLY_B[0]) * 0.5,
  z: (GULLY_A[1] + GULLY_B[1]) * 0.5,
  yaw: Math.atan2(-(GULLY_B[1] - GULLY_A[1]), GULLY_B[0] - GULLY_A[0]),
  length: GULLY_LEN,
  width: 3.2,
});

export const GULLY_BANK = 18.4;

/** 索道南头前的塌路。正路断开，只从东侧石沿绕过去。 */
export function inPathBreak(x, z) {
  return z < 24.6 && z > 20.8 && Math.abs(signedPath(x, z)) < 2.35;
}

export function onEastLedge(x, z) {
  const signed = signedPath(x, z);
  return z < 26.4 && z > 18.4 && signed > 2.5 && signed < 7.1;
}

/** 过涧之后西侧的望台。看得见听风台，走不通，要退回主脊。 */
export function onOverlook(x, z) {
  const signed = signedPath(x, z);
  return z < 1.8 && z > -5.2 && signed < -4.6 && signed > -9.4;
}

function ridgeBody(x, z) {
  const spine = spineHeight(z, { south: 20.2, rise: 0.038 });
  const signed = signedPath(x, z);
  let h = ridgeTop(pathX, x, z, spine, 17);
  const onDeck = Math.hypot(x - DECK.x, z - DECK.z);
  if (onDeck < DECK.r + 10) {
    const pad = spineHeight(DECK.z, { south: 20.2, rise: 0.038 });
    const k = 1 - smoothstep(DECK.r - 1.2, DECK.r + 0.4, onDeck);
    h = h * (1 - k) + pad * k;
    h += dropOffPad(onDeck, DECK.r, DECK.r + 8.5, 14);
  } else if (!onOverlook(x, z)) {
    h += dropToCloud(signed, LEFT_LIP, 15);
  }
  h += riseCliff(signed, x, z, RIGHT_LIP, 17);
  if (inPathBreak(x, z) && !onEastLedge(x, z)) h -= 7.2;
  return h;
}

function inRavineCut(x, z) {
  const signed = signedPath(x, z);
  return Math.abs(z - RAVINE_Z) < RAVINE_LIP
    && signed > -LEFT_LIP - 1.4
    && signed < RIGHT_LIP + 1.4;
}

/** 深涧切穿山脊，床底落到云海里。人只从索道过。 */
export function groundHeight(x, z) {
  const h = ridgeBody(x, z);
  const signed = signedPath(x, z);
  if (signed < -LEFT_LIP - 1.2 || signed > RIGHT_LIP + 1.2) return h;
  const dz = Math.abs(z - RAVINE_Z);
  if (dz > RAVINE_LIP + 0.15) return h;
  const wall = 1 - smoothstep(RAVINE_HALF - 1.6, RAVINE_LIP, dz);
  const floor = CLOUD_Y - 6.2;
  return h * (1 - wall) + Math.min(h, floor) * wall;
}

let deckEnds = null;
let gullyEnds = null;

export function bridgeEnds() {
  if (!deckEnds) deckEnds = BRIDGE.ends.map(([x, z]) => groundHeight(x, z) + 0.06);
  return deckEnds;
}

export function gullyBridgeEnds() {
  if (!gullyEnds) gullyEnds = GULLY_BRIDGE.ends.map(([x, z]) => groundHeight(x, z) + 0.06);
  return gullyEnds;
}

function bridgeDeck(bridge, ends, x, z, g) {
  if (!bridge.on(x, z)) return g;
  return Math.max(g, ends[0] + (ends[1] - ends[0]) * bridge.along(x, z));
}

export function terrainHeight(x, z) {
  const g = groundHeight(x, z);
  return bridgeDeck(GULLY_BRIDGE, gullyBridgeEnds(), x, z, bridgeDeck(BRIDGE, bridgeEnds(), x, z, g));
}

function inGully(x, z) {
  if (z > -20.5 || z < -34.2) return false;
  if (Math.hypot(x - DECK.x, z - DECK.z) < DECK.r - 0.15) return false;
  return groundHeight(x, z) < GULLY_BANK;
}

export function edgeOver(x, z) {
  const signed = signedPath(x, z);
  const onDeck = Math.hypot(x - DECK.x, z - DECK.z);
  let side = Math.max(-LEFT_LIP - signed, signed - RIGHT_LIP);
  if (onDeck < DECK.r + 1.6) side = Math.min(side, onDeck - (DECK.r - 0.35));
  const ends = Math.abs(z) - (HALF - 5);
  if (Math.abs(z) > HALF - 14 && Math.abs(z) < HALF - 3.2 && pathDist(x, z) < 3.8) {
    return Math.min(side, -0.2);
  }
  let o = Math.max(side, ends);
  if (inRavineCut(x, z) && !BRIDGE.on(x, z)) {
    o = Math.max(o, RAVINE_LIP - Math.abs(z - RAVINE_Z) + 0.45);
  }
  if (inGully(x, z) && !GULLY_BRIDGE.on(x, z)) {
    o = Math.max(o, GULLY_BANK - groundHeight(x, z) + 0.4);
  }
  if (BRIDGE.on(x, z) || GULLY_BRIDGE.on(x, z)) return Math.min(o, -0.25);
  if (onOverlook(x, z)) o = Math.min(o, -0.35);
  if (inPathBreak(x, z) && !onEastLedge(x, z)) o = Math.max(o, 0.55);
  return o;
}

/**
 * 深涧里不在索道上：贴着索道的送回桥面，其余推回最近的岸。
 * 涧心的坡度是平的，只靠 edgeOver 推不动。
 */
function holdGully(x, z) {
  if (GULLY_BRIDGE.on(x, z) || !inGully(x, z)) return null;
  const t = Math.min(1, Math.max(0, GULLY_BRIDGE.along(x, z)));
  const ends = GULLY_BRIDGE.ends;
  return {
    x: ends[0][0] + (ends[1][0] - ends[0][0]) * t,
    z: ends[0][1] + (ends[1][1] - ends[0][1]) * t,
    nx: 0,
    nz: z > GULLY_BRIDGE.z ? 1 : -1,
    hit: true,
  };
}

export function holdOnRidge(x, z) {
  const gully = holdGully(x, z);
  if (gully) return gully;
  if (BRIDGE.on(x, z) || !inRavineCut(x, z)) return null;
  const halfW = BRIDGE.width * 0.5 - 0.06;
  const dx = x - BRIDGE.x;
  if (Math.abs(z - RAVINE_Z) <= BRIDGE.length * 0.5 - 0.15 && Math.abs(dx) < halfW + 0.55) {
    const side = dx >= 0 ? 1 : -1;
    return { x: BRIDGE.x + side * halfW, z, nx: -side, nz: 0, hit: true };
  }
  const south = z >= RAVINE_Z;
  return {
    x,
    z: south ? RAVINE_Z + RAVINE_LIP + 0.2 : RAVINE_Z - RAVINE_LIP - 0.2,
    nx: 0,
    nz: south ? 1 : -1,
    hit: true,
  };
}

export function terrainNormal(x, z, eps) {
  return normalFrom(terrainHeight, x, z, eps);
}

const EDGE = HALF + BORDER_OUT;
export const GRID_X = gridAxis([[-EDGE, 5.5], [-HALF, 2.5], [-32, 1.12], [28, 2.4], [HALF, 5.5], [EDGE]]);
export const GRID_Z = gridAxis([[-EDGE, 5.5], [-HALF, 2.2], [-80, 1.32], [1, 1.32], [2.2, 0.72], [17.8, 0.72], [19, 1.32], [80, 2.2], [HALF, 5.5], [EDGE]]);
export const GRID = GRID_X;
