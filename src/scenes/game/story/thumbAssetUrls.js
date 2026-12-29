/**
 * 离线派生缩略图/立牌 WebP 的路径映射（纯函数，零副作用）。
 * 原 public/portraits/ 下的 .jpg 立绘与 -stand.png 立牌原图一字节未动；
 * 上层数据 url/portrait 字符串保持原样，仅展示层与底层加载请求映射到独立派生目录。
 *
 * 维护约束：以后新增或替换 public/portraits/ 下的 .jpg 立绘或 -stand.png 立牌后，
 * 运行 `node tools/derive_portraits.cjs` 重新生成派生副本（原图保持只读）。
 */

/** 把 .../portraits/<dir>/<name>.jpg 映射到 .../portrait-thumb/<dir>/<name>.jpg（非 jpg 或立牌 png 原样返回）。 */
export function avatarThumb(portraitUrl) {
  const s = String(portraitUrl || '');
  if (!s.includes('/portraits/') || !s.toLowerCase().endsWith('.jpg')) return s;
  return s.replace('/portraits/', '/portrait-thumb/');
}

/** 把 .../portraits/<dir>/<name>-stand.png 映射到 .../portrait-stands/<dir>/<name>-stand.webp（640px 高 WebP 派生副本）。 */
export function standTextureUrl(standPngUrl) {
  const s = String(standPngUrl || '');
  if (!s.includes('/portraits/') || !s.endsWith('-stand.png')) return s;
  return s.replace('/portraits/', '/portrait-stands/').replace(/-stand\.png$/, '-stand.webp');
}
