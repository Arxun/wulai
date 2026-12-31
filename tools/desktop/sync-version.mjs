// 把桌面壳 package.json 的版本号对齐根 package.json（单一事实来源）
import fs from 'node:fs';

const root = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const dp = 'desktop/package.json';
const d = JSON.parse(fs.readFileSync(dp, 'utf8'));
d.version = root.version;
fs.writeFileSync(dp, JSON.stringify(d, null, 2) + '\n');
console.log('desktop version synced ->', d.version);
