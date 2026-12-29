/**
 * 道人御剑「动态蒙太奇」核心渲染引擎（纯浏览器 Canvas，不依赖 React/Three）。
 *
 * 特点：
 * - renderAt(t) 是纯函数式按时间采样：同一 t 永远画出同一帧，便于实时播放、任意拖动进度条验收与 MediaRecorder 逐帧录制成 MP4/WebM。
 * - 两镜头交叉淡化 + 缓入缓出曲线运镜（非线性干推）+ 三层速度视差软雾 + 沿剑身流光 + 极轻胶片颗粒。
 * - 只做视觉增强，不生成任何文字、不改原图人物五官。
 */

const BASE = (import.meta.env && import.meta.env.BASE_URL) || '/wulai/';

export function cgAssetUrl(rel) {
  return `${BASE}cg/${rel}`;
}

export const ESCORT_FLIGHT_FILES = [
  'ch5/daozhi-rescue/flight-keyframe.jpg',
  'ch5/daozhi-rescue/00-flight-dive.jpg',
];

export const FLIGHT_SHOT_DUR = 4.4;
export const FLIGHT_CROSSFADE = 0.8;
/** 两镜头重叠交叉淡化后的总时长（秒） */
export const ESCORT_FLIGHT_TOTAL = FLIGHT_SHOT_DUR * 2 - FLIGHT_CROSSFADE; // 8.0s

const SHOT_CAMERA = [
  {
    // 镜头 1：高空破云大景，顺着剑尖方向（左上剑柄 → 右上剑尖）向前推镜
    from: { cx: 0.5, cy: 0.51, zoom: 1.05, rot: 0 },
    to: { cx: 0.575, cy: 0.44, zoom: 1.175, rot: -0.008 },
    // 剑身轴线：左下剑格处 → 右上剑尖处（归一化坐标）
    axis: { x0: 0.08, y0: 0.86, x1: 0.86, y1: 0.22 },
  },
  {
    // 镜头 2：偏航俯冲灯海，顺着左上方剑柄 → 右下方剑尖与灯河方向推进放大
    from: { cx: 0.5, cy: 0.47, zoom: 1.05, rot: -0.004 },
    to: { cx: 0.62, cy: 0.595, zoom: 1.215, rot: 0.009 },
    axis: { x0: 0.09, y0: 0.25, x1: 0.86, y1: 0.94 },
  },
];

export function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function smoothstep(a, b, x) {
  const t = clamp01((x - a) / (b - a || 1e-6));
  return t * t * (3 - 2 * t);
}

export function easeInOutCubic(x) {
  const t = clamp01(x);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function shotCameraAt(shotIndex, localT) {
  const k = SHOT_CAMERA[shotIndex];
  const e = easeInOutCubic(localT / FLIGHT_SHOT_DUR);
  return {
    cx: lerp(k.from.cx, k.to.cx, e),
    cy: lerp(k.from.cy, k.to.cy, e),
    zoom: lerp(k.from.zoom, k.to.zoom, e),
    rot: lerp(k.from.rot, k.to.rot, e),
    axis: k.axis,
  };
}

/** 纯函数时间轴：给定时间 t（秒）返回要绘制的镜头层与透明度 */
export function flightTimelineAt(t) {
  const time = Math.max(0, Number(t) || 0);
  const shot1Start = FLIGHT_SHOT_DUR - FLIGHT_CROSSFADE; // 3.6s
  const layers = [];
  if (time < FLIGHT_SHOT_DUR + FLIGHT_CROSSFADE * 0.5) {
    layers.push({
      shotIndex: 0,
      alpha: 1 - smoothstep(shot1Start, FLIGHT_SHOT_DUR, time),
      cam: shotCameraAt(0, Math.min(time, FLIGHT_SHOT_DUR)),
    });
  }
  if (time >= shot1Start) {
    const local1 = Math.max(0, time - shot1Start);
    layers.push({
      shotIndex: 1,
      alpha: smoothstep(shot1Start, FLIGHT_SHOT_DUR, time),
      cam: shotCameraAt(1, Math.min(local1, FLIGHT_SHOT_DUR)),
    });
  }
  return {
    layers: layers.filter((l) => l.alpha > 0.001),
    done: time >= ESCORT_FLIGHT_TOTAL,
    progress: clamp01(time / ESCORT_FLIGHT_TOTAL),
  };
}

/** chapter1 buildEscortArrivalLines 的 22 句逐字镜像（供 URL 对比预览切片使用；正式接线直接传内存数组） */
export function buildEscortAllLines() {
  const dPortrait = `${BASE}portraits/daozhi/daozhi.jpg`;
  const wPortrait = `${BASE}portraits/wanning/wanning.jpg`;
  return [
    { id: 'narr', name: '', portrait: '', text: '青白剑光在湿木栈口一收。方才一路飞得太快，风刀子似的往领口里灌，小武落地时腿一软，晚宁和青芜一左一右把他架住了。道人收剑入鞘，先往栈道两头看了看，才压低声音开口。' },
    { id: 'daozhi', name: '天都观执事道人', portrait: dPortrait, text: '这儿不是说话的地方。贫道是天都观外堂管灯帖过名的执事道人，奉法旨接守灯人家验引过帖——只送到这儿，峰顶观前落不得剑。' },
    { id: 'wanning', name: '晚宁', portrait: wPortrait, text: '落不得剑？我看你刚才御剑飞得挺自在，怎么偏把剑收在这儿？你既然是管灯帖的，我问你——十天前上山送灯帖的晚姝，现在人在哪儿？观里为什么留她？' },
    { id: 'daozhi', name: '天都观执事道人', portrait: dPortrait, text: '令姐……在观里好着呢，就是旧库档册多，留她多核几日。你，别硬撑了——把手腕伸过来。' },
    { id: 'narr', name: '', portrait: '', text: '道人的目光落在小武脸上，两根手指搭上脉，没一会儿眉头就皱起来了。他从袖里摸出个小瓷瓶，倒出三粒青白药丸，拈了一粒递到小武手心里，把剩下两粒连瓶子一块塞过来。' },
    { id: 'daozhi', name: '天都观执事道人', portrait: dPortrait, text: '吞下这粒。这是固魂丹，我自己搓的粗丸子，外堂人走阴路怕丢魂时含一粒——止痛，把你剩下的魂先稳住。瓶里还有两粒，药劲散了再含，别当糖豆吃。' },
    { id: 'narr', name: '', portrait: '', text: '药苦得舌根发麻。过了一会儿，胸口那种像被人硬生生扯着的剧痛慢慢退下去了，手脚也有了力气，只是胸口最深处还是空落落的一小块。' },
    { id: 'xiaowu', name: '小武', portrait: '', text: '……不疼了。劲也回来了。道长，这药能把我被山拿走的那半条补回来不？' },
    { id: 'daozhi', name: '天都观执事道人', portrait: dPortrait, text: '想什么呢。只固不补——疼是药给你止住的，少的魂它一粒也补不回来。去阴气重的地方要是觉得胸口又发紧，再含一粒。' },
    { id: 'wanning', name: '晚宁', portrait: wPortrait, text: '那跟我们去天都观！观里丹房总有好药，总有大夫吧？找观主说说情，把姐姐的灯帖回执也一道讨了！' },
    { id: 'daozhi', name: '天都观执事道人', portrait: dPortrait, text: '姑奶奶，你可小点声！千万别去丹房挂号。内堂丹房的药治不了山应的押，更要紧的是——你前脚报上去，后脚观主就知道有个缺了半条魂的人带着山应印记上山了。' },
    { id: 'daozhi', name: '天都观执事道人', portrait: dPortrait, text: '你猜他见了先给你们治病，还是先把守灯户的名字往名册里一填？……这节骨眼，观门你们暂时别沾。这也是我不肯送你们到观门口的缘故。' },
    { id: 'daozhi', name: '天都观执事道人', portrait: dPortrait, text: '还有件事，你们心里得有个数。今天一早，峰上传下来大年「封关」的令——封关以七日为期。七日一到开坛核档落印，盖的是「定局仙印」。' },
    { id: 'daozhi', name: '天都观执事道人', portrait: dPortrait, text: '那枚仙印一落下去，名册上的名字便「坐实不可更易」，成了板上钉钉的仙籍，连观主自己也不能翻悔。' },
    { id: 'wanning', name: '晚宁', portrait: wPortrait, text: '七日？！我姐姐已经被扣了十天了——名册上到底写的谁的名字？你们现在封关，是要把谁的名字钉死在上面？！' },
    { id: 'daozhi', name: '天都观执事道人', portrait: dPortrait, text: '我只知道前头核档拖了这些天，内堂已经在催落印的日子了。名字的事，等你们从灯市活着回来、弄清楚册页上的门道再说不迟。' },
    { id: 'narr', name: '', portrait: '', text: '道人把药瓶往小武怀里按了按。晚宁脸色一白，攥着小武袖口的手一下收紧了。道人看着她，眼神软了一瞬，又把脸板起来。' },
    { id: 'daozhi', name: '天都观执事道人', portrait: dPortrait, text: '顺着这条栈道往北走，底下那片灯市夜里什么人都接待——跑阴差的、卖药的、打听的，消息比我们观里的文书活泛。你们想查灯帖去了哪、被山收走的魂往哪去了，去那儿比在观门口磕头有用。', fx: { id: 'sword-ward', at: 'player', duration: 3.4 } },
    { id: 'xiaowu', name: '小武', portrait: '', text: '道长……你这么帮我们，不怕观里知道了怪罪？' },
    { id: 'daozhi', name: '天都观执事道人', portrait: dPortrait, text: '怪罪？外堂管了三十年灯帖，往上送的帖子我经手过不少。有些名字，我不想再一笔一笔记下去了。' },
    { id: 'narr', name: '', portrait: '', text: '他顿了顿，提剑转身。剑光重新掠起，一闪就化进了北面云海。晚宁望着剑光去的方向，轻声说：“他不是不肯送我们到观门口……他是在躲着观门，怕我们被认出来。”' },
    { id: 'xiaowu', name: '小武', portrait: '', text: '药先顶着。走，去灯市——姐姐的灯帖，还有我这半条魂，都得到那儿打听明白。' },
  ];
}

/** 落地 K01 / K02 字幕卡数据：原 22 句切片 0–3 与 4–9，一字不改 */
export function buildLandingSlideData(allLines) {
  const lines = allLines || buildEscortAllLines();
  return {
    k01: {
      file: 'ch5/daozhi-rescue/01-sword-cloud-sea.jpg',
      src: cgAssetUrl('ch5/daozhi-rescue/01-sword-cloud-sea.jpg'),
      motion: 'zoomOut',
      lines: lines.slice(0, 4).map((l) => ({ name: l.name, text: l.text, portrait: l.portrait, marks: null })),
    },
    k02: {
      file: 'ch5/daozhi-rescue/02-soul-pill.jpg',
      src: cgAssetUrl('ch5/daozhi-rescue/02-soul-pill.jpg'),
      motion: 'zoomIn',
      lines: lines.slice(4, 10).map((l) => ({ name: l.name, text: l.text, portrait: l.portrait, marks: null })),
    },
  };
}

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createMistSprite(seed, tint) {
  const c = document.createElement('canvas');
  c.width = 320;
  c.height = 160;
  const ctx = c.getContext('2d');
  const rng = makeRng(seed);
  for (let i = 0; i < 9; i++) {
    const cx = 70 + rng() * 180;
    const cy = 55 + rng() * 50;
    const r = 38 + rng() * 48;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, `rgba(${tint},0.22)`);
    g.addColorStop(0.5, `rgba(${tint},0.11)`);
    g.addColorStop(1, `rgba(${tint},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * 1.45, r * 0.62, (rng() - 0.5) * 0.25, 0, Math.PI * 2);
    ctx.fill();
  }
  return c;
}

function createNoisePatternCanvas() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(128, 128);
  const rng = makeRng(9917);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = rng() > 0.5 ? 255 : 0;
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

export class EscortMontageRenderer {
  constructor(canvas, { width = 1920, height = 1080 } = {}) {
    this.canvas = canvas;
    this.canvas.width = width;
    this.canvas.height = height;
    this.width = width;
    this.height = height;
    this.ctx = canvas.getContext('2d');
    this.images = [];
    this.sprites = [
      createMistSprite(101, '178,198,216'),
      createMistSprite(202, '200,216,228'),
      createMistSprite(303, '150,176,198'),
    ];
    const rng = makeRng(7723);
    this.puffs = Array.from({ length: 30 }, (_, i) => {
      const layer = i % 3;
      return {
        layer,
        x0: rng() * 1.6 - 0.3,
        y0: 0.18 + rng() * 0.72,
        speed: (0.085 + layer * 0.075 + rng() * 0.04) * (layer === 2 ? -1 : 1),
        scale: 0.55 + layer * 0.5 + rng() * 0.45,
        alpha: 0.16 + layer * 0.05 + rng() * 0.07,
        rot: (rng() - 0.5) * 0.25,
        sprite: i % 3,
      };
    });
    this.motes = Array.from({ length: 36 }, () => ({
      u0: rng(),
      vOff: (rng() - 0.5) * 0.08,
      speed: 0.24 + rng() * 0.32,
      size: 1.2 + rng() * 2.6,
      alpha: 0.18 + rng() * 0.34,
    }));
    this.noiseCanvas = createNoisePatternCanvas();
    this.noisePattern = this.ctx.createPattern(this.noiseCanvas, 'repeat');
    this.vignette = null;
  }

  async load() {
    this.images = await Promise.all(ESCORT_FLIGHT_FILES.map((rel) => new Promise((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`蒙太奇图片加载失败: ${rel}`));
      img.src = cgAssetUrl(rel);
    })));
    return this;
  }

  drawShotLayer(img, cam, alpha) {
    if (!img || alpha <= 0) return;
    const { ctx, width: W, height: H } = this;
    ctx.save();
    ctx.globalAlpha = alpha;
    const sw = img.width / cam.zoom;
    const sh = img.height / cam.zoom;
    const sx = Math.max(0, Math.min(img.width - sw, cam.cx * img.width - sw / 2));
    const sy = Math.max(0, Math.min(img.height - sh, cam.cy * img.height - sh / 2));
    // 画布略外扩 3% 避免轻微旋转露黑角
    ctx.translate(W / 2, H / 2);
    ctx.rotate(cam.rot);
    const dw = W * 1.035;
    const dh = H * 1.035;
    ctx.drawImage(img, sx, sy, sw, sh, -dw / 2, -dh / 2, dw, dh);
    ctx.restore();
  }

  renderAt(t) {
    const { ctx, width: W, height: H } = this;
    if (!this.images.length) return false;
    const tl = flightTimelineAt(t);
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#0a1018';
    ctx.fillRect(0, 0, W, H);

    for (const l of tl.layers) {
      this.drawShotLayer(this.images[l.shotIndex], l.cam, l.alpha);
    }

    // 第一层：背景流雾（柔和普通混合）
    ctx.globalCompositeOperation = 'screen';
    for (const p of this.puffs) {
      if (p.layer !== 0) continue;
      const span = 1.7;
      const u = (((p.x0 + p.speed * t) % span) + span) % span - 0.35;
      const x = u * W;
      const y = p.y0 * H + Math.sin(t * 0.7 + p.sprite) * 10;
      const w = 420 * p.scale;
      const h = 190 * p.scale;
      ctx.save();
      ctx.globalAlpha = p.alpha * 0.75;
      ctx.translate(x, y);
      ctx.rotate(p.rot);
      ctx.drawImage(this.sprites[p.sprite], -w / 2, -h / 2, w, h);
      ctx.restore();
    }

    // 沿当前镜头剑身轴线（剑柄 → 剑尖）流动的剑气流光细带与微粒，随交叉淡化同步过渡
    for (const l of tl.layers) {
      const axis = l.cam.axis || SHOT_CAMERA[0].axis;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = l.alpha;
      ctx.lineCap = 'round';
      for (let i = 0; i < 7; i++) {
        const phase = ((t * 0.55 + i * 0.17) % 1 + 1) % 1;
        const u0 = phase - 0.22;
        const u1 = phase + 0.12;
        const ax = lerp(axis.x0, axis.x1, u0) * W;
        const ay = lerp(axis.y0, axis.y1, u0) * H + Math.sin(i * 1.7) * 16;
        const bx = lerp(axis.x0, axis.x1, u1) * W;
        const by = lerp(axis.y0, axis.y1, u1) * H + Math.sin(i * 1.7) * 16;
        if (bx < -80 || ax > W + 80 || bx < ax) continue;
        const grad = ctx.createLinearGradient(ax, ay, bx, by);
        grad.addColorStop(0, 'rgba(110,210,255,0)');
        grad.addColorStop(0.5, `rgba(150,228,255,${0.085 + (i % 3) * 0.028})`);
        grad.addColorStop(1, 'rgba(225,250,255,0)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 2.2 + (i % 3) * 1.3;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        const mx = (ax + bx) / 2;
        const my = (ay + by) / 2 - 12;
        ctx.quadraticCurveTo(mx, my, bx, by);
        ctx.stroke();
      }

      for (const m of this.motes) {
        const u = (m.u0 + m.speed * t) % 1;
        const x = lerp(axis.x0, axis.x1, u) * W;
        const y = lerp(axis.y0, axis.y1, u) * H + m.vOff * H;
        ctx.fillStyle = `rgba(190,240,255,${(m.alpha * Math.sin(u * Math.PI)).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, m.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 前景高速薄雾丝（增强速度视差）
    ctx.globalCompositeOperation = 'screen';
    for (const p of this.puffs) {
      if (p.layer === 0) continue;
      const span = 1.8;
      const u = (((p.x0 - (Math.abs(p.speed) + p.layer * 0.06) * t * 1.35) % span) + span) % span - 0.4;
      const x = u * W;
      const y = (p.y0 * 0.85 + 0.12) * H;
      const w = 560 * p.scale;
      const h = 210 * p.scale;
      ctx.save();
      ctx.globalAlpha = p.alpha * (p.layer === 2 ? 0.62 : 0.48);
      ctx.translate(x, y);
      ctx.rotate(p.rot * 0.5);
      ctx.drawImage(this.sprites[p.sprite], -w / 2, -h / 2, w, h);
      ctx.restore();
    }

    // 轻暗角 + 胶片颗粒（极淡）
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    if (!this.vignette) {
      const g = ctx.createRadialGradient(W * 0.5, H * 0.5, H * 0.32, W * 0.5, H * 0.5, W * 0.62);
      g.addColorStop(0, 'rgba(4,10,18,0)');
      g.addColorStop(1, 'rgba(4,10,18,0.32)');
      this.vignette = g;
    }
    ctx.fillStyle = this.vignette;
    ctx.fillRect(0, 0, W, H);
    if (this.noisePattern) {
      const frame = Math.floor(t * 24);
      ctx.save();
      ctx.globalAlpha = 0.018;
      ctx.translate((frame * 37) % 128, (frame * 53) % 128);
      ctx.fillStyle = this.noisePattern;
      ctx.fillRect(-128, -128, W + 256, H + 256);
      ctx.restore();
    }
    ctx.restore();
    return tl.done;
  }
}
