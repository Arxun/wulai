// 生成人物立绘。读 cast.json，按每个角色的镜头清单调 MiniMax image-01，存到 public/portraits/generated/。
//
//   node tools/portrait/gen.mjs                      # 生成全部
//   node tools/portrait/gen.mjs --role=wanshu        # 只生成一个角色
//   node tools/portrait/gen.mjs --role=wanshu --shot=expr-soft   # 只生成一张
//   node tools/portrait/gen.mjs --ref                # 后续镜头用该角色的头像做参考，保持同一个人
//
// key 从 ~/.claude/settings.json 的 ANTHROPIC_AUTH_TOKEN 取，不写死在仓库里。

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const API = 'https://api.minimaxi.com/v1/image_generation';

const argv = process.argv.slice(2);
const only = (argv.find((a) => a.startsWith('--role=')) || '').split('=')[1];
const onlyShot = (argv.find((a) => a.startsWith('--shot=')) || '').split('=')[1];
const useRef = argv.includes('--ref');
const refPath = (argv.find((a) => a.startsWith('--ref=')) || '').split('=')[1];

function token() {
  const s = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.claude/settings.json'), 'utf8'));
  const t = s?.env?.ANTHROPIC_AUTH_TOKEN;
  if (!t) throw new Error('~/.claude/settings.json 里没有 ANTHROPIC_AUTH_TOKEN');
  return t;
}

async function generate(prompt, aspect, subjectPath) {
  const body = {
    model: 'image-01',
    prompt,
    aspect_ratio: aspect,
    n: 1,
    response_format: 'url',
    prompt_optimizer: false,
  };
  if (subjectPath) {
    // subject_reference.image_file 必须带 data URI 前缀，纯 base64 会被当成 URL 去解析然后报
    // "disallowed image url: localhost or private address not allowed"
    const ext = path.extname(subjectPath).slice(1).replace('jpg', 'jpeg') || 'jpeg';
    const buf = fs.readFileSync(subjectPath);
    body.subject_reference = [
      { type: 'character', image_file: `data:image/${ext};base64,${buf.toString('base64')}` },
    ];
  }
  const res = await fetch(API, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (json?.base_resp?.status_code !== 0) {
    throw new Error(`生成失败 ${JSON.stringify(json?.base_resp || json)}`);
  }
  const url = json.data?.image_urls?.[0];
  if (!url) throw new Error(`没拿到图片地址 ${JSON.stringify(json)}`);
  const buf = Buffer.from(await (await fetch(url)).arrayBuffer());
  return buf;
}

async function retry(fn, times = 3) {
  let last;
  for (let i = 0; i < times; i++) {
    try {
      return await fn();
    } catch (e) {
      last = e;
      console.error(`  第 ${i + 1} 次失败：${e.message}`);
      await new Promise((r) => setTimeout(r, 4000 * (i + 1)));
    }
  }
  throw last;
}

const spec = JSON.parse(fs.readFileSync(path.join(HERE, 'cast.json'), 'utf8'));
const roles = spec.roles.filter((r) => !only || r.id === only);
if (!roles.length) throw new Error(`没有这个角色：${only}`);

for (const role of roles) {
  const dir = path.join(ROOT, 'public/portraits', role.id);
  fs.mkdirSync(dir, { recursive: true });
  const shots = role.shots.filter((s) => !onlyShot || s.key === onlyShot);
  for (const shot of shots) {
    const out = path.join(dir, `${shot.key}.jpg`);
    if (fs.existsSync(out) && !argv.includes('--force')) {
      console.log(`跳过 ${role.id}/${shot.key}（已有）`);
      continue;
    }
    // role.style 可以覆盖全局 style（比如主角穿现代户外装，就不能沿用"不要出现现代服饰"）
    // 画风放最前面，参考图带进来的写实感会压过后面的提示词
    const prompt = [role.style || spec.style, shot.extra, role.look].filter(Boolean).join('\n\n');
    // 参考图用这个角色已经定稿的头像，让后面的表情、动作是同一个人
    const ref = refPath
      ? path.resolve(ROOT, refPath)
      : useRef
        ? path.join(dir, `${role.id}.jpg`)
        : null;
    console.log(`生成 ${role.id}/${shot.key}（${shot.aspect}）`);
    const buf = await retry(() => generate(prompt, shot.aspect, ref && fs.existsSync(ref) ? ref : null));
    fs.writeFileSync(out, buf);
    console.log(`  → ${path.relative(ROOT, out)}  ${(buf.length / 1024).toFixed(0)} KB`);
  }
}
console.log('完');
