import { useEffect, useState } from 'react';
import { GameIcon } from '../ui/gameIcons';
import { combat } from '../stores/combatStore';
import { vehicle } from '../vehicles/runtime';
import { ETERU_SKILL_DEFS } from '../skills/eteru/eteruSkillDefs';
import { getEteruCd, requestEteruSkill } from '../skills/eteru/eteruSkillRuntime';
import { eteruUnlockStatus } from '../skills/skillUnlocks';
import { matCount } from '../story/relics';

/** 读取手机术法盘的轻量快照（100ms 刷新，只在面板打开时高频刷新冷却）。 */
export default function MobileSpellWheel() {
  const [open, setOpen] = useState(false);
  const [snap, setSnap] = useState(() => ({ mp: combat.mp, dead: combat.dead, cds: {} }));

  useEffect(() => {
    if (!open) {
      // 面板收起时只显示「术」圆钮不显示 CD：降为 1s 低频只检查上车/死亡状态，不再每秒 10 次空转
      const id = setInterval(() => {
        setSnap((prev) => {
          const inCar = vehicle.inCar;
          if (prev.inCar === inCar && prev.dead === combat.dead) return prev;
          return { ...prev, dead: combat.dead, inCar };
        });
      }, 1000);
      return () => clearInterval(id);
    }
    const id = setInterval(() => {
      const cds = {};
      for (const d of ETERU_SKILL_DEFS) cds[d.key] = getEteruCd(d.key);
      setSnap({ mp: combat.mp, dead: combat.dead, cds, inCar: vehicle.inCar });
    }, 100);
    return () => clearInterval(id);
  }, [open]);

  useEffect(() => {
    if (snap.inCar) setOpen(false);
  }, [snap.inCar]);

  if (snap.inCar || vehicle.inCar) return null;

  return (
    <>
      {open && (
        <div
          className="spell-wheel-backdrop"
          onPointerDown={(e) => {
            e.preventDefault();
            setOpen(false);
          }}
        />
      )}
      <div className={`spell-wheel-root${open ? ' is-open' : ''}`}>
        {open && (
          <div className="spell-wheel-panel" role="menu" aria-label="术法列表">
            <div className="spell-wheel-title">术法 · 点选释放</div>
            <div className="spell-wheel-grid">
              {ETERU_SKILL_DEFS.every((d) => !eteruUnlockStatus(d).ok) && (
                <div className="spell-wheel-empty" style={{ gridColumn: '1 / -1', padding: '12px 8px', fontSize: 12, color: '#d8cbb0', textAlign: 'center' }}>尚未习得术法 · 随等级领悟或参悟秘籍后自动出现</div>
              )}
              {ETERU_SKILL_DEFS.filter((d) => eteruUnlockStatus(d).ok).map((d) => {
                const cd = snap.cds[d.key] || 0;
                const us = eteruUnlockStatus(d);
                const cdFrac = cd > 0 ? Math.min(1, cd / Math.max(1, d.cd)) : 0;
                const lowMp = us.ok && snap.mp < d.mp;
                const disabled = snap.dead || (us.ok && cd > 0.05);
                return (
                  <button
                    key={d.key}
                    type="button"
                    className={`spell-wheel-item${lowMp ? ' is-lowmp' : ''}${disabled ? ' is-cd' : ''}${!us.ok ? ' is-locked' : ''}`}
                    style={{ '--sp-c': d.color }}
                    aria-label={`${d.name}${!us.ok ? ' 未解锁' : cd > 0.05 ? ` 冷却${Math.ceil(cd)}秒` : ''}`}
                    title={!us.ok ? `${d.name} · ${us.how || us.hint}` : `${d.name} · 耗蓝 ${d.mp}${d.costMat ? ` · 每次耗 1 陨星令（余 ${matCount(d.costMat)}）` : ''}`}
                    disabled={disabled}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      const res = requestEteruSkill(d.key);
                      if (res.ok) setOpen(false);
                    }}
                  >
                    <span className="spell-wheel-ico">
                      <GameIcon name={d.icon} color={d.color} className="spell-wheel-icon" />
                      {cdFrac > 0 && us.ok && <span className="mobile-cd-sweep" style={{ '--cd-frac': cdFrac }} />}
                      {cd > 0.05 && us.ok && <span className="spell-wheel-cd">{Math.ceil(cd)}</span>}
                      <em className="spell-wheel-mp">{us.ok ? d.mp : us.shortTag}</em>
                    </span>
                    <span className="spell-wheel-name">{d.name}{d.costMat && us.ok ? `(${matCount(d.costMat)})` : ''}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <button
          type="button"
          className={`spell-wheel-fab${open ? ' is-on' : ''}`}
          aria-label={open ? '收起术法' : '展开术法'}
          aria-expanded={open}
          onPointerDown={(e) => {
            e.preventDefault();
            setOpen((v) => !v);
          }}
        >
          <GameIcon name="uiSpell" className="spell-wheel-fab-icon" />
          <span>术</span>
        </button>
      </div>
    </>
  );
}
