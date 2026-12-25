import { useEffect, useState } from 'react';
import { GameIcon } from '../ui/gameIcons';
import { combat } from '../stores/combatStore';
import { vehicle } from '../vehicles/runtime';
import { ETERU_SKILL_DEFS } from '../skills/eteru/eteruSkillDefs';
import { getEteruCd, requestEteruSkill } from '../skills/eteru/eteruSkillRuntime';

/** 读取手机术法盘的轻量快照（100ms 刷新，只在面板打开时高频刷新冷却）。 */
export default function MobileSpellWheel() {
  const [open, setOpen] = useState(false);
  const [snap, setSnap] = useState(() => ({ mp: combat.mp, dead: combat.dead, cds: {} }));

  useEffect(() => {
    const id = setInterval(() => {
      const cds = {};
      for (const d of ETERU_SKILL_DEFS) cds[d.key] = getEteruCd(d.key);
      setSnap({ mp: combat.mp, dead: combat.dead, cds, inCar: vehicle.inCar });
    }, 100);
    return () => clearInterval(id);
  }, []);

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
              {ETERU_SKILL_DEFS.map((d) => {
                const cd = snap.cds[d.key] || 0;
                const cdFrac = cd > 0 ? Math.min(1, cd / Math.max(1, d.cd)) : 0;
                const lowMp = snap.mp < d.mp;
                const disabled = snap.dead || cd > 0.05;
                return (
                  <button
                    key={d.key}
                    type="button"
                    className={`spell-wheel-item${lowMp ? ' is-lowmp' : ''}${disabled ? ' is-cd' : ''}`}
                    style={{ '--sp-c': d.color }}
                    aria-label={`${d.name}${cd > 0.05 ? ` 冷却${Math.ceil(cd)}秒` : ''}`}
                    title={`${d.name} · 耗蓝 ${d.mp}`}
                    disabled={disabled}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      const res = requestEteruSkill(d.key);
                      if (res.ok) setOpen(false);
                    }}
                  >
                    <span className="spell-wheel-ico">
                      <GameIcon name={d.icon} color={d.color} className="spell-wheel-icon" />
                      {cdFrac > 0 && <span className="mobile-cd-sweep" style={{ '--cd-frac': cdFrac }} />}
                      {cd > 0.05 && <span className="spell-wheel-cd">{Math.ceil(cd)}</span>}
                      <em className="spell-wheel-mp">{d.mp}</em>
                    </span>
                    <span className="spell-wheel-name">{d.name}</span>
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
