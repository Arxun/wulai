import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { SPEAKERS } from '../story/script';
import { avatarThumb, standTextureUrl } from '../story/thumbAssetUrls';
import { chapterView } from '../story/chapter1';
import { chapterViewForFrame } from '../story/castViewFrame';
import { hiddenChestsOnMap } from '../maps/kit/hiddenChestsData';

function walkFiles(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walkFiles(p, out);
    else out.push(p);
  }
  return out;
}

/** 极简 JPEG SOF 尺寸读取（仅用于断言缩略图精确 192×256）。 */
function jpegSize(buf) {
  let off = 2;
  while (off < buf.length) {
    if (buf[off] !== 0xff) break;
    const marker = buf[off + 1];
    const len = buf.readUInt16BE(off + 2);
    if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
      return { height: buf.readUInt16BE(off + 5), width: buf.readUInt16BE(off + 7) };
    }
    off += 2 + len;
  }
  return null;
}

describe('离线派生缩略图与立牌 WebP（原文件不动，独立目录齐全）', () => {
  it('81 张 .jpg 立绘全部有等比高 256 缩略图且 public/portraits 原图仍在；映射函数对 base 前缀与立牌安全处理', () => {
    const root = path.resolve('public/portraits');
    const jpgs = walkFiles(root).filter((f) => f.endsWith('.jpg'));
    expect(jpgs.length).toBeGreaterThanOrEqual(80);
    for (const f of jpgs) {
      const rel = path.relative(root, f);
      const thumbPath = path.join('public/portrait-thumb', rel);
      expect(fs.existsSync(thumbPath), `缺缩略图 ${thumbPath}`).toBe(true);
      const size = jpegSize(fs.readFileSync(thumbPath));
      expect(size).toBeTruthy();
      expect(size.height).toBe(256); // 等比缩放，CSS object-position 裁切与原图一致
      expect(size.width).toBeGreaterThanOrEqual(120);
      expect(fs.existsSync(f)).toBe(true); // 原图未动仍在
    }
    expect(avatarThumb('/wulai/portraits/wanning/wanning.jpg')).toBe('/wulai/portrait-thumb/wanning/wanning.jpg');
    expect(avatarThumb('/portraits/xie/xie-white.jpg')).toBe('/portrait-thumb/xie/xie-white.jpg');
    expect(avatarThumb('/portraits/xiaowu/hud-avatar.png')).toBe('/portraits/xiaowu/hud-avatar.png');
    expect(avatarThumb('')).toBe('');
  });

  it('70 张 -stand.png 立牌全部有有效 WebP 派生文件（RIFF/WEBP 头）且显著更小；上层 st.url 仍指原 .png', () => {
    const root = path.resolve('public/portraits');
    const stands = walkFiles(root).filter((f) => f.endsWith('-stand.png'));
    expect(stands.length).toBe(70);
    for (const f of stands) {
      const rel = path.relative(root, f).replace(/-stand\.png$/, '-stand.webp');
      const wp = path.join('public/portrait-stands', rel);
      expect(fs.existsSync(wp), `缺立牌 WebP ${wp}`).toBe(true);
      const b = fs.readFileSync(wp);
      expect(b.length).toBeLessThan(fs.statSync(f).size);
      expect(b.toString('ascii', 0, 4)).toBe('RIFF');
      expect(b.toString('ascii', 8, 12)).toBe('WEBP');
    }
    expect(standTextureUrl('/wulai/portraits/wanning/wanning-stand.png')).toBe('/wulai/portrait-stands/wanning/wanning-stand.webp');
    expect(standTextureUrl('/portraits/a/b.png')).toBe('/portraits/a/b.png');

    for (const key of ['wanning', 'daozhi', 'patrolSenior']) {
      expect(SPEAKERS[key].portrait).toContain(`/portraits/${key}/${key}.jpg`); // 原 portrait 字段不变
    }
  });

  it('主角 GLB 默认走 Meshopt 无损压缩版且原文件保留作回退；体积预算锁防止回到超大未压缩包', () => {
    for (const name of ['xiaowu-rig.opt1024.glb', 'xiaowu-rig.lod60.glb']) {
      const p = path.join('public/models/hero', name);
      expect(fs.existsSync(p)).toBe(true);
      expect(fs.readFileSync(p).toString('ascii', 0, 4)).toBe('glTF');
    }
    // 原文件保留未动：离线烘焙工具与 ?heroGlb=orig 回退继续使用
    expect(fs.statSync('public/models/hero/xiaowu-rig.glb').size).toBeGreaterThan(12_000_000);
    const packedPath = path.join('public/models/hero', 'xiaowu-rig.meshopt.glb');
    const packed = fs.readFileSync(packedPath);
    expect(packed.toString('ascii', 0, 4)).toBe('glTF');
    expect(packed.length).toBeLessThan(6_500_000); // 11.48MB -> 5.85MB 体积预算锁
    const jsonLen = packed.readUInt32LE(12);
    const json = JSON.parse(packed.subarray(20, 20 + jsonLen).toString('utf8'));
    expect(json.extensionsRequired).toContain('EXT_meshopt_compression');

    const rigSrc = fs.readFileSync('src/scenes/game/hero/RiggedXiaowu.jsx', 'utf8');
    expect(rigSrc).toContain('const MODEL = HERO_RIG_MODEL;');
    expect(rigSrc).toContain("orig: publicUrl('/models/hero/xiaowu-rig.glb?v=run-shoulder-1'),");
    expect(rigSrc).toContain('useGLTF(modelUrl, false, true)');
  });

  it('Ch5NpcStands 不使用 useTexture（守原合批测试约束）且带 WebP 失败回退', () => {
    const src = fs.readFileSync('src/scenes/game/maps/kit/Ch5NpcStands.jsx', 'utf8');
    expect(src).not.toContain('useTexture(');
    expect(src).toContain('standTextureUrl(url)');
    expect(src).toContain('loader.load(url, applyTex');
  });
});

describe('chapterView 同帧快照与 spots() 静态模板缓存契约', () => {
  afterEach(async () => {
    const ss = await import('../story/storyStore');
    ss.closeTalkForce();
    const { chapter, applyChapter } = await import('../story/chapter1');
    applyChapter({}, chapter.where, {});
  });

  it('chapterView() 直调每次 fresh 不缓存；chapterViewForFrame 同 token 复用、异 token 重算、无 token 每次 fresh', () => {
    expect(chapterView()).not.toBe(chapterView());
    const a = chapterViewForFrame(123.456);
    const b = chapterViewForFrame(123.456);
    expect(a).toBe(b); // 同帧复用
    const c = chapterViewForFrame(123.567);
    expect(c).not.toBe(a); // 下一帧重算
    expect(chapterViewForFrame(null)).not.toBe(chapterViewForFrame(null)); // 无 token 不缓存
  });

  it('静态模板分支每次返回独立数组副本：调用方改返回数组不污染缓存，依赖 flag 变化立即失效', async () => {
    const { chapter, spots } = await import('../story/chapter1');
    const { setMapId } = await import('../maps/registry');
    const prevWhere = chapter.where;
    const prevAskFront = chapter.askFront;
    const prevAskHeard = chapter.askHeard;

    chapter.where = 'ch4-qingshan';
    setMapId('ch4-qingshan');
    chapter.askFront = false;
    chapter.askHeard = false;
    const a1 = spots();
    const a2 = spots();
    expect(a1).not.toBe(a2);
    expect(a1.length).toBe(a2.length);
    const baseLen = a1.length;
    a1.push({ id: 'fake', label: '假点', x: 0, z: 0 });
    expect(spots().length).toBe(baseLen); // 不被外部 push 污染
    expect(spots().some((s) => s.id === 'askCenter')).toBe(false);

    chapter.askFront = true;
    expect(spots().some((s) => s.id === 'askCenter')).toBe(true); // flag 改变立即出现
    chapter.askHeard = true;
    expect(spots().some((s) => s.id === 'askCenter')).toBe(false); // 听过立即消失
    chapter.askFront = false; chapter.askHeard = false;
    expect(spots().some((s) => s.id === 'askCenter')).toBe(false);

    // 隐藏宝箱多次取 spots 不重复追加
    setMapId('banshan');
    chapter.where = 'banshan';
    const lens = Array.from({ length: 8 }, () => spots().length);
    expect(new Set(lens).size).toBe(1);

    chapter.where = prevWhere; chapter.askFront = prevAskFront; chapter.askHeard = prevAskHeard;
  });
});
