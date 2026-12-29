import { useEffect, useState } from 'react';
import { SKILL_BINDS } from '../skills/binds';
import {
  REMAPPABLE_SKILLS,
  bindExtraKey,
  bindingsForSkill,
  formatKeyLabel,
  resetExtraKeys,
  unbindExtraKey,
  getEteruKeyCodes,
  setEteruKeyCode,
  resetEteruKeyCodes,
  getInnerBuffKeyCodes,
  setInnerBuffKeyCode,
  resetInnerBuffKeyCodes,
} from '../skills/keybinds';
import { INNER_BUFF_SKILLS, INNER_BUFF_BY_ID, describeInnerBuffEffect } from '../skills/buff/buffSkillDefs';
import MobileSlotPicker from './MobileSlotPicker';
import { combat, liveStats } from '../stores/combatStore';
import { GameIcon, SKILL_ICON_NAMES, itemIconName } from './gameIcons';
import { ETERU_SKILL_DEFS, describeDamageNumbers } from '../skills/eteru/eteruSkillDefs';
import { physicalUnlockStatus, innerUnlockStatus, eteruUnlockStatus, PHYSICAL_UNLOCKS } from '../skills/skillUnlocks';
import { canUseWulai } from '../story/chapter1';
import { matCount, METEOR_TOKEN_CAP, METEOR_TOKEN_BAG_CAP } from '../story/relics';

function physicalRowStatus(keyId) {
  if (keyId === 'wulai') {
    const ok = canUseWulai();
    return { ok, shortTag: ok ? '' : '剧情', how: PHYSICAL_UNLOCKS.wulai.how };
  }
  if (keyId === 'attack' || keyId === 'potion') return { ok: true, shortTag: '', how: '开局自带' };
  return physicalUnlockStatus(keyId === 'skill' ? 'heavy' : keyId);
}

function unlockNoteText(u, level) {
  if (!u) return '开局自带';
  if (u.type === 'level') return `升至 Lv.${u.level} 自动领悟（当前 Lv.${level}）`;
  return u.how || '';
}
import { eteruCastTime } from '../skills/eteru/eteruSkillRuntime';

const ROWS = [
  ...SKILL_BINDS.map((s) => ({
    keyId: s.id,
    bindId: ({ attack: 'attack', skill: 'heavy', whirl: 'whirl', wulai: 'wulai' })[s.id],
    name: s.name,
    desc: s.desc,
    mp: s.mp,
    cd: s.cd,
    icon: SKILL_ICON_NAMES[s.id],
  })),
  {
    keyId: 'potion',
    bindId: 'potion',
    name: '喝药（快捷药）',
    desc: '喝下背包里当前选为快捷的那瓶药。药没了会自动换成背包里还有的低一档药。',
    mp: 0,
    cd: 0,
    icon: itemIconName('potion', combat.quickPot),
  },
];

export default function SkillBindScreen({ pc }) {
  const [mode, setMode] = useState('core'); // 'core' | 'eteru'
  const [idOrIdx, setIdOrIdx] = useState(ROWS[0].keyId);
  const [selectedInnerId, setSelectedInnerId] = useState(null);
  const [eteruIdx, setEteruIdx] = useState(0);
  const [listening, setListening] = useState(false);
  const [eteruListening, setEteruListening] = useState(false);
  const [innerListening, setInnerListening] = useState(false);
  const [note, setNote] = useState('');
  const [, setTick] = useState(0);
  const refresh = () => setTick((t) => t + 1);

  useEffect(() => {
    setListening(false);
    setEteruListening(false);
    setInnerListening(false);
    setNote('');
  }, [mode]);

  const innerIndex = selectedInnerId ? INNER_BUFF_SKILLS.findIndex((d) => d.id === selectedInnerId) : -1;
  useEffect(() => {
    if (!innerListening) return undefined;
    const onKey = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.stopImmediatePropagation) e.stopImmediatePropagation();
      if (e.code === 'Escape') {
        setInnerListening(false);
        setNote('已取消改键。');
        return;
      }
      if (e.repeat || innerIndex < 0) return;
      const res = setInnerBuffKeyCode(innerIndex, e.code);
      if (!res.ok) {
        setNote(res.reason);
        return;
      }
      setInnerListening(false);
      setNote(`已绑定 ${formatKeyLabel(e.code)}。`);
      refresh();
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [innerListening, innerIndex]);

  // 武功招式改键监听（额外键模式，与原有逻辑一致）
  const bindId = ROWS.find((r) => r.keyId === idOrIdx)?.bindId || ROWS[0].bindId;
  useEffect(() => {
    if (!listening) return undefined;
    const onKey = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.stopImmediatePropagation) e.stopImmediatePropagation();
      if (e.code === 'Escape') {
        setListening(false);
        setNote('已取消绑定。');
        return;
      }
      if (e.repeat) return;
      const res = bindExtraKey(bindId, e.code);
      if (!res.ok) {
        setNote(res.reason);
        return;
      }
      setListening(false);
      setNote(res.movedFrom ? `已绑定 ${formatKeyLabel(e.code)}（原属「${res.movedFrom}」的额外绑定已移过来）。` : `已绑定 ${formatKeyLabel(e.code)}。`);
      refresh();
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [listening, bindId]);

  // 术法释放键改键监听（直接替换该术法槽位键，冲突自动交换）
  useEffect(() => {
    if (!eteruListening) return undefined;
    const onKey = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.stopImmediatePropagation) e.stopImmediatePropagation();
      if (e.code === 'Escape') {
        setEteruListening(false);
        setNote('已取消改键。');
        return;
      }
      if (e.repeat) return;
      const res = setEteruKeyCode(eteruIdx, e.code);
      if (!res.ok) {
        setNote(res.reason);
        return;
      }
      setEteruListening(false);
      setNote(`已绑定 ${formatKeyLabel(e.code)}。`);
      refresh();
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [eteruListening, eteruIdx]);

  const bindMouse = (code, label) => {
    const res = bindExtraKey(bindId, code);
    if (!res.ok) setNote(res.reason);
    else setNote(res.movedFrom ? `已绑定${label}（从「${res.movedFrom}」移过来）。` : `已绑定${label}。`);
    refresh();
  };

  const bindSummaryFor = (r) => {
    const b = bindingsForSkill(r.bindId);
    const parts = [formatKeyLabel(b.fixed)];
    for (const c of b.extras.slice(0, 2)) parts.push(formatKeyLabel(c));
    if (b.extras.length > 2) parts.push(`+${b.extras.length - 2}`);
    return parts.join(' / ');
  };

  const cur = ROWS.find((r) => r.keyId === idOrIdx) || ROWS[0];
  const curUnlock = physicalRowStatus(cur.keyId);
  const coreBound = bindingsForSkill(cur.bindId);
  const skillMeta = REMAPPABLE_SKILLS.find((s) => s.id === cur.bindId);

  const switchMode = (next) => {
    setMode(next);
    setListening(false);
    setEteruListening(false);
    setInnerListening(false);
    setNote('');
  };

  const selectedInner = selectedInnerId ? INNER_BUFF_BY_ID[selectedInnerId] : null;
  if (selectedInner) {
    const codes = getInnerBuffKeyCodes();
    const st = liveStats();
    const previewStats = {
      atk: st.atk, def: st.def, maxHp: st.maxHp, maxMp: st.maxMp,
      // 若该内功当前正开着，基础值还原展示避免重复乘算
      baseDef: combat.innerBuffs?.ironBody > 0 && selectedInner.id === 'ironBody' ? Math.round(st.def / 1.6) : st.def,
      baseAtk: combat.innerBuffs?.sharpEdge > 0 && selectedInner.id === 'sharpEdge' ? Math.round(st.atk / 1.35) : st.atk,
    };
    return (
      <div className="paper-skill-layout">
        {renderCoreList()}
        <aside className="paper-skill-detail" aria-label="内功参数介绍">
          <div className="paper-skill-hero">
            <span className="paper-skill-hero__icon" style={{ color: selectedInner.color }}><GameIcon name={selectedInner.icon} /></span>
            <div>
              <p className="paper-kind">{selectedInner.tag}</p>
              <h3 className="paper-title">{selectedInner.name}</h3>
            </div>
          </div>
          <div className="paper-bonus">
            <span className="paper-bonus__tag">耗蓝 {selectedInner.mp}</span>
            <span className="paper-bonus__tag">冷却 {selectedInner.cd} 秒</span>
            <span className="paper-bonus__tag">持续 {selectedInner.duration} 秒</span>
          </div>
          {!pc && <MobileSlotPicker kind="skill" poolId={selectedInner.id} />}

          <div className="paper-param-card">
            <h4>内功效果介绍</h4>
            <p className="paper-param-line">{selectedInner.effectText}</p>
            <p className="paper-param-ref">{describeInnerBuffEffect(selectedInner, previewStats)}</p>
          </div>

          <div className="paper-param-card">
            <h4>生效方式与节奏</h4>
            <p className="paper-param-line">{selectedInner.rangeText}</p>
            <p className="paper-param-note">瞬发运功，不打断正在进行的攻击或走位；冷却较长（40–48s），未结束前无法重复开启。下方可自由改绑按键（含数字 1–8）。</p>
          </div>

          <div className="paper-param-card">
            <h4>习得方式{innerUnlockStatus(selectedInner).ok ? '（已习得）' : '（尚未习得）'}</h4>
            <p className="paper-param-line">{unlockNoteText(selectedInner.unlock, combat.level)}</p>
            {(selectedInner.id === 'ironBody' || selectedInner.id === 'sharpEdge') && (
              <p className="paper-param-note">搭配共鸣：金刚护体与锐金诀同时生效期间，所有攻击与术法的暴击率额外 +10%。</p>
            )}
          </div>

          <p className="paper-desc">{selectedInner.desc}</p>

          {pc ? (
            <div className="paper-keybox">
              <div className="paper-keybox__row">
                <span className="paper-keybox__label">释放按键</span>
                <span className="paper-keychip paper-keychip--fixed">{formatKeyLabel(codes[innerIndex])}</span>
              </div>
              <div className="paper-key-actions">
                <button
                  type="button"
                  className={`paper-btn ${innerListening ? 'paper-btn--listen' : 'paper-btn--gold'}`}
                  onClick={() => { setInnerListening((v) => !v); setNote(''); }}
                >
                  {innerListening ? '取消改键（Esc）' : `改「${selectedInner.name}」按键`}
                </button>
                <button
                  type="button"
                  className="paper-btn"
                  onClick={() => { resetInnerBuffKeyCodes(); setInnerListening(false); setNote('已恢复默认内功键（T / G / B / C）。'); refresh(); }}
                >
                  恢复默认内功键
                </button>
              </div>
              {innerListening && <div className="paper-listen-hint"><b>请按下想绑定的键…</b><span>若与其他内功键重复会自动互换；不可占用移动/常驻招式/术法键。</span></div>}
              {note && <p className="paper-bindnote">{note}</p>}
              <p className="paper-tip">左上角内功状态条会显示冷却秒数与剩余持续时间，点击图标也能直接运功。</p>
            </div>
          ) : null}
        </aside>
      </div>
    );
  }

  function renderCoreList() {
    const innerCodes = getInnerBuffKeyCodes();
    return (
      <div className="paper-skill-list" aria-label="技能列表">
        <div className="paper-subchips paper-skill-modes">
          <button type="button" className="paper-chip is-on">武功招式</button>
          <button type="button" className="paper-chip" onClick={() => switchMode('eteru')}>术法（1–6）</button>
        </div>
        <p className="paper-skill-intro">
          {pc
            ? '外功招式与内功增益同属武功；内功默认 T / G / B / C，可在右侧自行改键。'
            : '外功、内功与术法说明。右下大圆钮固定为普攻；环绕弧线前 4 键显示当前页技能，最上方切换键在「技能 1–4」与「技能 5–8」间切换；在下方把技能指定到 1～8 任意格。'}
        </p>
        {ROWS.map((r) => {
          const on = !selectedInner && r.keyId === idOrIdx;
          const us = physicalRowStatus(r.keyId);
          return (
            <button
              key={r.keyId}
              type="button"
              className={`paper-skill-row${on ? ' is-sel' : ''}`}
              onClick={() => { setSelectedInnerId(null); setIdOrIdx(r.keyId); setListening(false); setInnerListening(false); setNote(''); }}
            >
              <span className="paper-skill-row__icon"><GameIcon name={r.icon} /></span>
              <span className="paper-skill-row__main">
                <b>{r.name}</b>
                <small>
                  {r.mp > 0 ? `蓝耗 ${r.mp}` : '不耗蓝'}{r.cd > 0 ? ` · 冷却 ${r.cd}s` : ''}
                  {!us.ok && <em style={{ color: '#f0b860', fontStyle: 'normal' }}> · 未习得（{us.shortTag}）</em>}
                </small>
              </span>
              {pc && <span className="paper-skill-row__keys">{bindSummaryFor(r)}</span>}
            </button>
          );
        })}
        <div className="paper-list-group-label">内功增益（持续 {INNER_BUFF_SKILLS.map((d) => d.duration).join('/')}s）</div>
        {INNER_BUFF_SKILLS.map((d, i) => {
          const iu = innerUnlockStatus(d);
          return (
            <button
              key={d.id}
              type="button"
              className={`paper-skill-row${selectedInnerId === d.id ? ' is-sel' : ''}`}
              onClick={() => { setSelectedInnerId(d.id); setListening(false); setInnerListening(false); setNote(''); }}
            >
              <span className="paper-skill-row__icon" style={{ color: d.color }}><GameIcon name={d.icon} /></span>
              <span className="paper-skill-row__main">
                <b>{d.name}</b>
                <small>
                  蓝耗 {d.mp} · 冷却 {d.cd}s · 持续 {d.duration}s
                  {!iu.ok && <em style={{ color: '#f0b860', fontStyle: 'normal' }}> · 未习得（{iu.shortTag}）</em>}
                </small>
              </span>
              {pc && <span className="paper-skill-row__keys">{formatKeyLabel(innerCodes[i])}</span>}
            </button>
          );
        })}
      </div>
    );
  }

  if (mode === 'eteru') {
    const def = ETERU_SKILL_DEFS[eteruIdx] || ETERU_SKILL_DEFS[0];
    const codes = getEteruKeyCodes();
    const nums = describeDamageNumbers(def, liveStats().atk);
    return (
      <div className="paper-skill-layout">
        <div className="paper-skill-list" aria-label="术法列表">
          <div className="paper-subchips paper-skill-modes">
            <button type="button" className="paper-chip" onClick={() => switchMode('core')}>武功招式</button>
            <button type="button" className="paper-chip is-on">术法（1–6）</button>
          </div>
          <p className="paper-skill-intro">
            {pc
              ? '术法按键默认 1–6（下方可改键）。落点类术法会自动锁定施法范围内最近怪物的脚下，并对其周围一圈造成范围伤害。'
              : '手机点击屏幕下方摇杆与技能键之间的「术」小圆钮，展开术法盘点选释放；释放成功后术法盘会自动收起。'}
          </p>
          {ETERU_SKILL_DEFS.map((d, i) => {
            const eu = eteruUnlockStatus(d);
            return (
              <button
                key={d.key}
                type="button"
                className={`paper-skill-row${eteruIdx === i ? ' is-sel' : ''}`}
                onClick={() => { setEteruIdx(i); setNote(''); setEteruListening(false); }}
              >
                <span className="paper-skill-row__icon" style={{ color: d.color }}><GameIcon name={d.icon} /></span>
                <span className="paper-skill-row__main">
                  <b>{d.key} · {d.name}</b>
                  <small>
                    耗蓝 {d.mp} · 冷却 {d.cd}s
                    {!eu.ok && <em style={{ color: '#f0b860', fontStyle: 'normal' }}> · 未习得（{eu.shortTag}）</em>}
                  </small>
                </span>
                {pc && <span className="paper-skill-row__keys">{formatKeyLabel(codes[i])}</span>}
              </button>
            );
          })}
        </div>

        <aside className="paper-skill-detail" aria-label="术法参数介绍">
          <div className="paper-skill-hero">
            <span className="paper-skill-hero__icon" style={{ color: def.color }}><GameIcon name={def.icon} /></span>
            <div>
              <p className="paper-kind">术法 · {def.key}</p>
              <h3 className="paper-title">{def.name}</h3>
            </div>
          </div>
          <div className="paper-bonus">
            <span className="paper-bonus__tag">耗蓝 {def.mp}</span>
            <span className="paper-bonus__tag">冷却 {def.cd} 秒</span>
            <span className="paper-bonus__tag">收势 {eteruCastTime(def.visualEnd).toFixed(2)} 秒</span>
            {def.costMat && <span className="paper-bonus__tag">每次耗 1 陨星令（现有 {matCount(def.costMat)} 枚）</span>}
          </div>
          {!pc && <MobileSlotPicker kind="skill" poolId={`eteru:${def.key}`} />}

          <div className="paper-param-card">
            <h4>习得方式{eteruUnlockStatus(def).ok ? '（已习得）' : '（尚未习得）'}</h4>
            <p className="paper-param-line">{unlockNoteText(def.unlock, combat.level)}</p>
            {def.costMat && (
              <p className="paper-param-note">
                释放媒介：每次释放消耗 1 枚陨星令（首悟剧情附赠 3 枚）。日常合成最多随身携带 {METEOR_TOKEN_BAG_CAP} 枚；特殊赠礼可突破背包线，全局游戏最大上限 {METEOR_TOKEN_CAP} 枚。在「背包 → 材料」页用陨星残铁 ×2 合成陨星令 ×1；残铁由各地小怪掉落（黄山 15%，其余 8%）。
              </p>
            )}
          </div>

          <div className="paper-param-card">
            <h4>伤害参数介绍</h4>
            <p className="paper-param-line">{def.damageText}</p>
            <p className="paper-param-ref">
              当前攻击 {liveStats().atk} 下参考：
              {nums.items.map((it) => `${it.label}约 ${it.raw}`).join('，')}
              {nums.dotSeconds ? `；火坑每秒约 ${Math.round(liveStats().atk * nums.dotDps)}、持续 ${nums.dotSeconds}s` : ''}
            </p>
            <p className="paper-param-note">参考值未计怪物防御减免、暴击与 ±15% 浮动，仅作直观标尺。</p>
          </div>

          <div className="paper-param-card">
            <h4>技能范围与释放</h4>
            <p className="paper-param-line">{def.rangeText}</p>
            <p className="paper-param-note">{def.modeText}</p>
          </div>

          <p className="paper-desc">{def.desc}</p>

          {pc && (
            <div className="paper-keybox">
              <div className="paper-keybox__row">
                <span className="paper-keybox__label">释放按键</span>
                <span className="paper-keychip paper-keychip--fixed">{formatKeyLabel(codes[eteruIdx])}</span>
              </div>
              <div className="paper-key-actions">
                <button
                  type="button"
                  className={`paper-btn ${eteruListening ? 'paper-btn--listen' : 'paper-btn--gold'}`}
                  onClick={() => { setEteruListening((v) => !v); setNote(''); }}
                >
                  {eteruListening ? '取消改键（Esc）' : `改「${def.name}」按键`}
                </button>
                <button
                  type="button"
                  className="paper-btn"
                  onClick={() => { resetEteruKeyCodes(); setEteruListening(false); setNote('已恢复默认 1–6 数字键。'); refresh(); }}
                >
                  恢复默认 1–6 键
                </button>
              </div>
              {eteruListening && <div className="paper-listen-hint"><b>请按下想绑定的键…</b><span>若与其他术法键重复会自动互换位置。</span></div>}
              {note && <p className="paper-bindnote">{note}</p>}
              <p className="paper-tip">术法收势结束后即可移动或接普攻；不同术法之间靠各自冷却限流，特效可并存。</p>
            </div>
          )}

        </aside>
      </div>
    );
  }

  return (
    <div className="paper-skill-layout">
      {renderCoreList()}

      <aside className="paper-skill-detail" aria-label="技能改键">
        <div className="paper-skill-hero">
          <span className="paper-skill-hero__icon"><GameIcon name={cur.icon} /></span>
          <div>
            <p className="paper-kind">招式</p>
            <h3 className="paper-title">{cur.name}</h3>
          </div>
        </div>
        <div className="paper-bonus">
          <span className="paper-bonus__tag">{cur.mp > 0 ? `消耗蓝 ${cur.mp}` : '不耗蓝'}</span>
          {cur.cd > 0 && <span className="paper-bonus__tag">冷却 {cur.cd} 秒</span>}
        </div>
        {!pc && cur.keyId !== 'potion' && <MobileSlotPicker kind="skill" poolId={cur.bindId} />}
        <p className="paper-desc">{cur.desc}</p>
        {cur.keyId !== 'potion' && (
          <p className="paper-tip">习得方式：{curUnlock.how}{cur.keyId === 'attack' ? '' : curUnlock.ok ? '（当前已习得）' : '（当前尚未习得）'}</p>
        )}

        {!pc && cur.keyId === 'potion' && <p className="paper-tip">药品快捷键位置请在「背包」里选中对应药水后，设置到手机药瓶 1 / 药瓶 2。</p>}

        {pc && (
          <div className="paper-keybox">
            <div className="paper-keybox__row">
              <span className="paper-keybox__label">常驻默认键</span>
              <span className="paper-keychip paper-keychip--fixed" title="常驻默认键不会被改走，老习惯始终可用">
                {formatKeyLabel(coreBound.fixed)}
              </span>
            </div>
            <div className="paper-keybox__row paper-keybox__row--wrap">
              <span className="paper-keybox__label">额外绑定键</span>
              {coreBound.extras.map((code) => (
                <span key={code} className="paper-keychip">
                  {formatKeyLabel(code)}
                  <button
                    type="button"
                    className="paper-keychip__x"
                    aria-label={`解绑 ${formatKeyLabel(code)}`}
                    onClick={() => { unbindExtraKey(cur.bindId, code); refresh(); }}
                  >
                    ×
                  </button>
                </span>
              ))}
              {!coreBound.extras.length && <span className="paper-note">尚未加绑额外键</span>}
            </div>

            <div className="paper-key-actions">
              <button
                type="button"
                className={`paper-btn ${listening ? 'paper-btn--listen' : 'paper-btn--gold'}`}
                onClick={() => { setListening((v) => !v); setNote(''); }}
              >
                {listening ? '取消录入（Esc）' : `+ 给「${skillMeta?.label}」按键`}
              </button>
              <button type="button" className="paper-btn" onClick={() => { resetExtraKeys(); setListening(false); setNote('已恢复默认鼠标左键普攻、右键崩击。'); refresh(); }}>
                恢复默认鼠标键
              </button>
            </div>
            {listening && (
              <div className="paper-listen-hint">
                <b>请按下想绑定的键…</b>
                <span>也可以直接选鼠标键：</span>
                <div className="paper-mouse-btns">
                  <button type="button" className="paper-btn" onMouseDown={(e) => e.preventDefault()} onClick={() => bindMouse('MouseLeft', '鼠标左键')}>鼠标左键</button>
                  <button type="button" className="paper-btn" onMouseDown={(e) => e.preventDefault()} onClick={() => bindMouse('MouseRight', '鼠标右键')}>鼠标右键</button>
                  <button type="button" className="paper-btn" onMouseDown={(e) => e.preventDefault()} onClick={() => bindMouse('MouseMiddle', '鼠标中键')}>鼠标中键</button>
                </div>
              </div>
            )}
            {note && <p className="paper-bindnote">{note}</p>}
            <p className="paper-tip">提示：WASD、Shift、Space、F 等移动与互动键为保留键；J / K / E / R / Q 常驻可用。</p>
          </div>
        )}
      </aside>
    </div>
  );
}
