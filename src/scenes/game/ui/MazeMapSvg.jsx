import { memo, useId } from 'react';
import { getMazeData, gx, gz } from '../maps/ch8-stele-maze/mazeGen';

/**
 * 《碑阵迷图》古风宣纸墨线藏宝图（纯矢量 SVG，零图片依赖，可交互点选）。
 * 坐标系：世界北为 -Z（图上方），南为 +Z（图下方），西 -X（左），东 +X（右），与玩家方位直觉一致。
 */

const WX0 = -65;   // 世界 x 起点（西）
const WZ0 = -66;   // 世界 z 起点（北）
const SPAN = 130;  // 世界跨距（米），对应 SVG 内部 700 单位
const PAD = 50;    // SVG 边距

export function mazeWorldToSvg(x, z) {
  const k = 700 / SPAN;
  return { sx: PAD + (x - WX0) * k, sy: PAD + (z - WZ0) * k, k };
}

/** 静态底层：宣纸肌理、墨墙与地名，memo 缓存避免随玩家蓝点刷新重算滤镜 */
const StaticParchmentLayer = memo(function StaticParchmentLayer({ uid, mini }) {
  const maze = getMazeData();
  const k = 700 / SPAN;
  const pt = (x, z) => mazeWorldToSvg(x, z);


  return (
    <g>
      <defs>
        <radialGradient id={`${uid}-paper`} cx="50%" cy="46%" r="68%">
          <stop offset="0%" stopColor="#f4e8ca" />
          <stop offset="68%" stopColor="#ead8ad" />
          <stop offset="100%" stopColor="#d5bc84" />
        </radialGradient>
        <filter id={`${uid}-grain`} x="0%" y="0%" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.65" numOctaves="3" seed="19" result="n" />
          <feColorMatrix type="matrix" values="0 0 0 0 0.35  0 0 0 0 0.25  0 0 0 0 0.12  0 0 0 0.075 0" in="n" result="tint" />
          <feComposite in="tint" in2="SourceGraphic" operator="in" result="clipped" />
          <feBlend in="SourceGraphic" in2="clipped" mode="multiply" />
        </filter>
      </defs>

      {/* 宣纸底与颗粒肌理 */}
      <rect x="4" y="4" width="792" height="792" rx="10" fill={`url(#${uid}-paper)`} filter={`url(#${uid}-grain)`} />

      {/* 复古双圈边框与四角回纹点 */}
      <rect x="14" y="14" width="772" height="772" rx="6" fill="none" stroke="#6d5230" strokeWidth="3.2" opacity="0.85" />
      <rect x="23" y="23" width="754" height="754" rx="4" fill="none" stroke="#6d5230" strokeWidth="1.2" opacity="0.6" />
      {[[14, 14], [786, 14], [14, 786], [786, 786]].map(([cx, cy], i) => (
        <circle key={i} cx={cx} cy={cy} r="6" fill="#7b3b24" opacity="0.85" />
      ))}


      {/* 碑墙墨线：按迷宫真实墙矩阵 vW/hW 逐段画 1m 粗方头线——交点处线帽重叠焊死无假缝，打通处留空即为真实走廊净宽 */}
      {(() => {
        const wallStroke = 1.0 * k; // 碑墙厚 1m 对应像素宽
        const segs = [];
        // 竖墙段：vW[ix][iz] 位于 x=gx(ix)，从 gz(iz)-CELL/2 到 gz(iz)+CELL/2
        for (let ix = 0; ix <= maze.N; ix++) {
          for (let iz = 0; iz < maze.N; iz++) {
            if (!maze.vW[ix][iz]) continue;
            const x = gx(ix);
            const z0 = gz(iz) - maze.CELL / 2;
            const z1 = gz(iz) + maze.CELL / 2;
            segs.push({ x1: pt(x, z0).sx, y1: pt(x, z0).sy, x2: pt(x, z1).sx, y2: pt(x, z1).sy });
          }
        }
        // 横墙段：hW[ix][iz] 位于 z=gz(iz)，从 gx(ix)-CELL/2 到 gx(ix)+CELL/2
        for (let iz = 0; iz <= maze.N; iz++) {
          for (let ix = 0; ix < maze.N; ix++) {
            if (!maze.hW[ix][iz]) continue;
            const z = gz(iz);
            const x0 = gx(ix) - maze.CELL / 2;
            const x1 = gx(ix) + maze.CELL / 2;
            segs.push({ x1: pt(x0, z).sx, y1: pt(x0, z).sy, x2: pt(x1, z).sx, y2: pt(x1, z).sy });
          }
        }
        // 合并为少量 path 子路径，一次 stroke 绘制无接缝且性能好
        const d = segs.map((s) => `M${s.x1.toFixed(2)} ${s.y1.toFixed(2)}L${s.x2.toFixed(2)} ${s.y2.toFixed(2)}`).join('');
        return <path d={d} fill="none" stroke="#3b2b1c" strokeWidth={wallStroke} strokeLinecap="square" opacity="0.94" />;
      })()}

      {/* 地名淡墨批字（非 mini 模式才显示小字，避免小预览图糊成一团） */}
      {!mini && (
        <g
          fontFamily="'Kaiti SC','STKaiti','KaiTi','Songti SC',serif"
          fill="#5a3d1e"
          textAnchor="middle"
          stroke="#efe2c2"
          strokeWidth="5"
          paintOrder="stroke"
          strokeLinejoin="round"
          opacity="0.95"
        >
          <text x={pt(-6.2, 44.8).sx} y={pt(-6.2, 44.8).sy + 5} fontSize="15">入口广场</text>
          <text x={pt(0, -4).sx} y={pt(0, -4).sy - 13} fontSize="15">镇魂碑</text>
          <text x={pt(gx(4.5), gz(14.5)).sx} y={pt(gx(4.5), gz(14.5)).sy + 5} fontSize="14">西碑亭</text>
          <text x={pt(gx(15.5), gz(5.5)).sx} y={pt(gx(15.5), gz(5.5)).sy + 5} fontSize="14">东碑亭</text>
          <text x={pt(0, 61).sx} y={pt(0, 61).sy + 8} fontSize="13" opacity="0.85">南 · 来路</text>
        </g>
      )}

      {/* 左上角指北针 */}
      <g transform="translate(64, 64)">
        <circle r="22" fill="rgba(245,233,202,0.85)" stroke="#6d5230" strokeWidth="1.6" />
        <path d="M0 -15 L5.5 4 L0 1 L-5.5 4 Z" fill="#a92d1f" />
        {!mini && <text y="15" fontSize="12" textAnchor="middle" fill="#5a3d1e" fontFamily="serif" fontWeight="700">北</text>}
      </g>

      {/* 右下角朱砂闲章装饰 */}
      {!mini && (
        <g transform="translate(722, 726)" opacity="0.82">
          <rect x="-18" y="-22" width="36" height="42" rx="3" fill="#b02b1d" />
          <text y="6" fontSize="20" textAnchor="middle" fill="#f7e7c8" fontFamily="'Kaiti SC','STKaiti',serif" fontWeight="700">舆</text>
          <text y="16" fontSize="0" fill="none">图</text>
        </g>
      )}
    </g>
  );
});

function ChestMark({ m, selected }) {
  const { sx, sy } = mazeWorldToSvg(m.x, m.z);
  const isSupply = m.kind === 'supply';
  const s = isSupply ? 0.72 : 1;
  return (
    <g transform={`translate(${sx}, ${sy}) scale(${s})`}>
      {selected && <circle r="22" fill="none" stroke="#d4881a" strokeWidth="2.5" strokeDasharray="4 3" />}
      {!m.opened && <circle r="17" fill={m.kind === 'casket' ? 'rgba(255,205,86,0.32)' : 'rgba(255,225,150,0.22)'} />}
      {m.opened ? (
        <g>
          <circle r="10.5" fill="#cbbca0" stroke="#7d6c52" strokeWidth="1.6" opacity="0.88" />
          <path d="M-5 0 L-1.5 4 L5.5 -4" fill="none" stroke="#4b3d2b" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      ) : (
        <g>
          <rect x="-10" y="-10" width="20" height="20" rx="3.5" fill="#fff3d6" stroke={m.kind === 'casket' ? '#b42b1d' : '#8a5728'} strokeWidth="2.2" />
          {/* 小宝匣矢量图标 */}
          <rect x="-6.2" y="-2.5" width="12.4" height="7.5" rx="1" fill={m.kind === 'casket' ? '#a33421' : '#8c5a2b'} />
          <path d="M-6.2 -2.5 C-6.2 -7.5 6.2 -7.5 6.2 -2.5 Z" fill={m.kind === 'casket' ? '#c44931' : '#a8713b'} />
          <rect x="-1.4" y="-2.8" width="2.8" height="4" fill="#ffd66b" />
          {m.locked && (
            <circle cx="10" cy="10" r="5.8" fill="#b42318" stroke="#fff4d8" strokeWidth="1.3" />
          )}
          {m.locked && <text x="10" y="12.5" fontSize="7.5" textAnchor="middle" fill="#fff4d8" fontFamily="sans-serif" fontWeight="700">封</text>}
        </g>
      )}
      <circle r="19" fill="transparent" />
    </g>
  );
}

function WeaponMark({ m, selected }) {
  const { sx, sy } = mazeWorldToSvg(m.x, m.z);
  return (
    <g transform={`translate(${sx}, ${sy})`}>
      {selected && <circle r="26" fill="none" stroke="#d4881a" strokeWidth="2.8" strokeDasharray="5 3" />}
      {!m.opened && (
        <>
          <circle r="21" fill="rgba(214,48,49,0.16)" stroke="#c83228" strokeWidth="1.4" opacity="0.9" />
          <circle r="16" fill="#f8e8c8" stroke="#b32920" strokeWidth="2" />
          {/* 竖立朱砂古剑 */}
          <path d="M0 -13 L3.2 -8 L2.2 5 L-2.2 5 L-3.2 -8 Z" fill="#cf2a26" stroke="#5c100b" strokeWidth="1" />
          <rect x="-5.8" y="5" width="11.6" height="2.6" rx="1" fill="#d6a13a" stroke="#5c100b" strokeWidth="0.7" />
          <rect x="-1.3" y="7.6" width="2.6" height="5" fill="#3f2612" />
          <circle cx="0" cy="13.2" r="1.8" fill="#cf2a26" />
          {m.locked && <circle cx="13" cy="-12" r="5.2" fill="#b42318" stroke="#fff4d8" strokeWidth="1.2" />}
          {m.locked && <text x="13" y="-9.6" fontSize="7" textAnchor="middle" fill="#fff4d8" fontWeight="700">封</text>}
        </>
      )}
      {m.opened && (
        <g>
          <circle r="11.5" fill="#cbbca0" stroke="#7d6c52" strokeWidth="1.6" />
          <path d="M-5 0 L-1.5 4 L5.5 -4" fill="none" stroke="#4b3d2b" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
      <circle r="22" fill="transparent" />
    </g>
  );
}

function GateMark({ m, selected }) {
  const { sx, sy } = mazeWorldToSvg(m.x, m.z);
  const w = Math.max(14, (m.hw || 2.6) * 2 * (700 / SPAN) * 0.85);
  return (
    <g transform={`translate(${sx}, ${sy})`}>
      {selected && <rect x={-w / 2 - 5} y="-10" width={w + 10} height="20" rx="5" fill="none" stroke="#d4881a" strokeWidth="2.2" />}
      <rect
        x={-w / 2}
        y="-4.5"
        width={w}
        height="9"
        rx="2"
        fill={m.opened ? 'rgba(82,130,108,0.55)' : '#b32a1e'}
        stroke={m.opened ? '#527b66' : '#5e130c'}
        strokeWidth="1.2"
        strokeDasharray={m.opened ? '4 3' : undefined}
      />
      <rect x="-1.8" y="-7" width="3.6" height="14" fill={m.opened ? '#527b66' : '#ffd27a'} />
      <rect x={-w / 2} y="-10" width={w} height="20" fill="transparent" />
    </g>
  );
}

export default function MazeMapSvg({ markers = [], playerPos = null, selectedKey = '', onSelect, mini = false, style }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');

  // 未开启优先画、已开启垫底下，让还没拿的重要宝物不被灰勾挡住
  const sorted = [...markers].sort((a, b) => {
    const rank = (m) => (m.opened ? 0 : m.kind === 'weapon' ? 4 : m.kind === 'casket' || m.kind === 'hidden' ? 3 : 2);
    return rank(a) - rank(b);
  });

  return (
    <svg viewBox="0 0 800 800" style={{ display: 'block', width: '100%', height: '100%', ...style }} role="img" aria-label="碑阵迷图">
      <StaticParchmentLayer uid={uid} mini={mini} />
      {sorted.map((m) => (
        <g
          key={m.key}
          data-mm-marker={m.key}
          style={{ cursor: onSelect ? 'pointer' : 'default' }}
          onClick={(e) => {
            if (!onSelect) return;
            e.stopPropagation();
            onSelect(m.key);
          }}
        >
          {m.kind === 'gate' && <GateMark m={m} selected={m.key === selectedKey} />}
          {(m.kind === 'casket' || m.kind === 'hidden' || m.kind === 'supply') && <ChestMark m={m} selected={m.key === selectedKey} />}
          {m.kind === 'weapon' && <WeaponMark m={m} selected={m.key === selectedKey} />}
        </g>
      ))}

      {/* 玩家实时位置蓝点（仅在迷宫内传入 playerPos 时显示） */}
      {playerPos && (() => {
        const { sx, sy } = mazeWorldToSvg(playerPos.x, playerPos.z);
        const dx = Math.sin(playerPos.yaw || 0), dz = Math.cos(playerPos.yaw || 0);
        const deg = Math.atan2(dx, -dz) * (180 / Math.PI);
        return (
          <g transform={`translate(${sx}, ${sy})`} pointerEvents="none">
            <circle r="15" fill="rgba(30,136,229,0.24)" />
            <circle r="9" fill="#1e88e5" stroke="#ffffff" strokeWidth="2.5" />
            <g transform={`rotate(${deg})`}>
              <path d="M0 -13 L6 -3 L-6 -3 Z" fill="#ffffff" stroke="#0d47a1" strokeWidth="1.2" strokeLinejoin="round" />
            </g>
          </g>
        );
      })()}
    </svg>
  );
}
