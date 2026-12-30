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
import {
  BOTTOM_SLOT_DEFS,
  getBottomSlotCodes,
  setBottomSlotCode,
  resetBottomSlotCodes,
  resolveBottomSlot,
  bindSkillToBottomSlot,
} from './bottomBarSlots';
import { isPoolSkillLearned } from '../skills/skillUnlocks';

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
  const [selectedSlotIdx, setSelectedSlotIdx] = useState(0);
  const [slotListeningIdx, setSlotListeningIdx] = useState(null);
  const [note, setNote] = useState('');
  const [, setTick] = useState(0);
  const refresh = () => setTick((t) => t + 1);

  // 用户拍板：技能栏与 Esc 技能页只展示「已习得」技能；未习得技能（含内功、外功、术法）一律不在列表与详情展示
  const visibleRows = ROWS.filter((r) => physicalRowStatus(r.keyId).ok);
  const visibleInners = INNER_BUFF_SKILLS.filter((d) => innerUnlockStatus(d).ok);
  const visibleEteru = ETERU_SKILL_DEFS
    .map((d, origIdx) => ({ d, origIdx }))
    .filter(({ d }) => eteruUnlockStatus(d).ok);
  const curEteruEntry = visibleEteru.find((e) => e.origIdx === eteruIdx) || visibleEteru[0] || null;
  const activeEteruOrigIdx = curEteruEntry ? curEteruEntry.origIdx : 0;

  useEffect(() => {
    setListening(false);
    setEteruListening(false);
    setInnerListening(false);
    setSlotListeningIdx(null);
    setNote('');
  }, [mode]);

  // 底部快捷槽键位录入监听（技能页右侧「修改快捷键」面板使用）
  useEffect(() => {
    if (slotListeningIdx == null) return undefined;
    const onKey = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.stopImmediatePropagation) e.stopImmediatePropagation();
      if (e.code === 'Escape') {
        setSlotListeningIdx(null);
        setNote('已取消改键。');
        return;
      }
      if (e.repeat) return;
      const res = setBottomSlotCode(slotListeningIdx, e.code);
      if (!res.ok) {
        setNote(res.reason);
        return;
      }
      setSlotListeningIdx(null);
      setNote('');
      refresh();
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [slotListeningIdx]);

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
  const bindId = (visibleRows.find((r) => r.keyId === idOrIdx) || visibleRows[0]).bindId;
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
      const res = setEteruKeyCode(activeEteruOrigIdx, e.code);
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
  }, [eteruListening, activeEteruOrigIdx]);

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

  const cur = visibleRows.find((r) => r.keyId === idOrIdx) || visibleRows[0];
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

  function renderModeTabs() {
    return (
      <div className="paper-subchips paper-skill-modes paper-skill-modes--lg">
        <button type="button" className={`paper-chip${mode === 'core' ? ' is-on' : ''}`} onClick={() => switchMode('core')}>武功招式</button>
        <button type="button" className={`paper-chip${mode === 'eteru' ? ' is-on' : ''}`} onClick={() => switchMode('eteru')}>术法（1–6）</button>
        {pc && (
          <button
            type="button"
            className={`paper-chip skill-hotkey-open-btn${mode === 'hotbarKeys' ? ' is-on' : ''}`}
            onClick={() => switchMode('hotbarKeys')}
          >
            修改快捷键
          </button>
        )}
      </div>
    );
  }

  if (mode === 'hotbarKeys') {
    const selMeta = BOTTOM_SLOT_DEFS[selectedSlotIdx] || BOTTOM_SLOT_DEFS[0];
    const selResolved = resolveBottomSlot(selMeta.idx);
    const selCode = getBottomSlotCodes()[selMeta.idx];
    const selSkillLabel = selResolved.isPotion
      ? (selResolved.potType === 'quick' ? `快捷药（当前：${combat.pots[combat.quickPot] != null ? '' : ''}${({ hp: '回血丹', hpMid: '凝元丹', hpBig: '还魂丹', mp: '清心露', mpBig: '凝神露' })[combat.quickPot] || '血药'}）` : '回蓝药（清心露 / 凝神露）')
      : (selResolved.skill ? selResolved.skill.name : '空槽（当前无已习得技能绑定此键）');

    // 可一键绑到本槽键的已习得技能候选
    const outerCands = visibleRows
      .filter((r) => ['attack', 'heavy', 'whirl', 'wulai'].includes(r.bindId) && isPoolSkillLearned(r.bindId))
      .map((r) => ({ key: `o:${r.bindId}`, label: r.name, ref: { type: 'outer', id: r.bindId } }));
    const innerCands = visibleInners.map((d) => ({ key: `i:${d.id}`, label: d.name, ref: { type: 'inner', d } }));
    const eteruCands = visibleEteru.map(({ d }) => ({ key: `e:${d.key}`, label: d.name, ref: { type: 'eteru', d } }));

    const renderSlotRow = (meta) => {
      const r = resolveBottomSlot(meta.idx);
      const on = selectedSlotIdx === meta.idx;
      const curName = r.isPotion
        ? (r.potType === 'quick' ? '快捷药' : '回蓝药')
        : (r.skill ? r.skill.name : '空槽');
      return (
        <button
          key={meta.idx}
          type="button"
          className={`paper-skill-row${on ? ' is-sel' : ''}`}
          onClick={() => { setSelectedSlotIdx(meta.idx); setSlotListeningIdx(null); setNote(''); }}
        >
          <span className="paper-skill-row__main">
            <b>{meta.label}</b>
            <small>当前格内：{curName}</small>
          </span>
          <span className="paper-skill-row__keys">
            <span className="paper-btn" style={{ padding: '4px 12px', fontSize: 14 }}>
              {slotListeningIdx === meta.idx ? '按新键…' : r.keyLabel}
            </span>
          </span>
        </button>
      );
    };

    return (
      <div className="paper-skill-layout">
        <div className="paper-skill-list" aria-label="底部快捷栏键位列表">
          {renderModeTabs()}
          <div className="paper-list-group-label">底部技能快捷位（9 格）</div>
          {BOTTOM_SLOT_DEFS.slice(0, 9).map(renderSlotRow)}
          <div className="paper-list-group-label">底部道具快捷位（2 格）</div>
          {BOTTOM_SLOT_DEFS.slice(9, 11).map(renderSlotRow)}
        </div>
        <aside className="paper-skill-detail" aria-label="修改底部快捷键">
          <div className="paper-skill-hero">
            <div>
              <p className="paper-kind">底部快捷栏快捷键</p>
              <h3 className="paper-title">{selMeta.label}</h3>
            </div>
          </div>
          <div className="paper-bonus">
            <span className="paper-bonus__tag">当前槽位键：{formatKeyLabel(selCode)}</span>
            <span className="paper-bonus__tag">格内对应：{selSkillLabel}</span>
          </div>

          <div className="paper-actions" style={{ marginTop: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="paper-btn paper-btn--gold"
              onClick={() => { setSlotListeningIdx(slotListeningIdx === selMeta.idx ? null : selMeta.idx); setNote(''); }}
            >
              {slotListeningIdx === selMeta.idx ? '取消录入' : `录入新键（当前 ${formatKeyLabel(selCode)}）`}
            </button>
            <button
              type="button"
              className="paper-btn"
              onClick={() => { resetBottomSlotCodes(); setSlotListeningIdx(null); setNote('已恢复全部默认快捷键。'); refresh(); }}
            >
              恢复默认键位
            </button>
          </div>
          {slotListeningIdx !== null && <p className="paper-bindnote">请直接按下新的键盘按键（Esc 取消）。</p>}
          {note && <p className="paper-bindnote">{note}</p>}

          {selMeta.idx < 9 && (
            <div className="paper-param-card" style={{ marginTop: 12 }}>
              <h4>把已习得技能放到此槽键（{formatKeyLabel(selCode)}）</h4>
              <p className="paper-note" style={{ margin: '0 0 8px' }}>点选后把该技能的按键改到此槽位键上，二者对应即自动出现在底部该槽。</p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {[...outerCands, ...innerCands, ...eteruCands].map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    className="paper-chip"
                    onClick={() => {
                      const res = bindSkillToBottomSlot(selMeta.idx, c.ref);
                      setNote(res.ok ? `已将「${c.label}」对应到 ${formatKeyLabel(selCode)}。` : (res.reason || '改键失败'));
                      refresh();
                    }}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
          )}
          <p className="paper-note" style={{ marginTop: 10 }}>规则：槽位键与技能当前绑定键一致时，该技能自动出现在底部对应槽格内；道具槽直接对应喝药功能。</p>
        </aside>
      </div>
    );
  }

  const selectedInner = selectedInnerId && innerUnlockStatus(selectedInnerId).ok ? INNER_BUFF_BY_ID[selectedInnerId] : null;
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

          {(selectedInner.id === 'ironBody' || selectedInner.id === 'sharpEdge') && (
            <div className="paper-param-card">
              <p className="paper-param-note" style={{ margin: 0 }}>搭配共鸣：金刚护体与锐金诀同时生效期间，所有攻击与术法的暴击率额外 +10%。</p>
            </div>
          )}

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
        {renderModeTabs()}
        <p className="paper-skill-intro">
          {pc
            ? '外功招式与内功增益同属武功；内功默认 T / G / B / C，可在右侧自行改键。'
            : '外功、内功与术法说明。右下大圆钮固定为普攻；周围 8 个技能键全部同屏保留（1～4 内圈贴普攻、5～8 外圈），未习得显示暗色占位、学会后自动在默认格点亮；在右侧把已学技能指定到技能 1～8 任意格。'}
        </p>
        {visibleRows.map((r) => {
          const on = !selectedInner && r.keyId === cur.keyId;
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
        <div className="paper-list-group-label">内功增益{visibleInners.length ? `（持续 ${visibleInners.map((d) => d.duration).join('/')}s）` : ''}</div>
        {!visibleInners.length && <p className="paper-note" style={{ padding: '6px 8px', fontSize: 12 }}>尚未习得内功 · 随等级领悟或获得内功秘籍后在此出现。</p>}
        {visibleInners.map((d) => {
          const i = INNER_BUFF_SKILLS.indexOf(d);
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
    if (!curEteruEntry) {
      return (
        <div className="paper-skill-layout">
          <div className="paper-skill-list" aria-label="术法列表">
            {renderModeTabs()}
            <p className="paper-skill-intro">尚未习得术法 · 随等级领悟或参悟秘籍后自动出现在此列表。</p>
          </div>
          <aside className="paper-skill-detail" aria-label="术法参数介绍">
            <p className="paper-desc">还没有已习得的术法。跟随剧情推进、等级领悟或开启隐藏木匣获得术法秘籍后，术法会在这里显示。</p>
          </aside>
        </div>
      );
    }
    const def = curEteruEntry.d;
    const codes = getEteruKeyCodes();
    const nums = describeDamageNumbers(def, liveStats().atk);
    return (
      <div className="paper-skill-layout">
        <div className="paper-skill-list" aria-label="术法列表">
          {renderModeTabs()}
          <p className="paper-skill-intro">
            {pc
              ? '术法按键默认 1–6（下方可改键）。落点类术法会自动锁定施法范围内最近怪物的脚下，并对其周围一圈造成范围伤害。'
              : '手机点击屏幕下方摇杆与技能键之间的「术」小圆钮，展开术法盘点选释放；释放成功后术法盘会自动收起。'}
          </p>
          {visibleEteru.map(({ d, origIdx }) => {
            const eu = eteruUnlockStatus(d);
            return (
              <button
                key={d.key}
                type="button"
                className={`paper-skill-row${def.key === d.key ? ' is-sel' : ''}`}
                onClick={() => { setEteruIdx(origIdx); setNote(''); setEteruListening(false); }}
              >
                <span className="paper-skill-row__icon" style={{ color: d.color }}><GameIcon name={d.icon} /></span>
                <span className="paper-skill-row__main">
                  <b>{d.key} · {d.name}</b>
                  <small>
                    耗蓝 {d.mp} · 冷却 {d.cd}s
                    {!eu.ok && <em style={{ color: '#f0b860', fontStyle: 'normal' }}> · 未习得（{eu.shortTag}）</em>}
                  </small>
                </span>
                {pc && <span className="paper-skill-row__keys">{formatKeyLabel(codes[origIdx])}</span>}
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

          {def.costMat && (
            <div className="paper-param-card">
              <p className="paper-param-note" style={{ margin: 0 }}>
                释放媒介：每次释放消耗 1 枚陨星令（首悟剧情附赠 3 枚）。日常合成最多随身携带 {METEOR_TOKEN_BAG_CAP} 枚；特殊赠礼可突破背包线，全局游戏最大上限 {METEOR_TOKEN_CAP} 枚。在「背包 → 材料」页用陨星残铁 ×2 合成陨星令 ×1；残铁由各地小怪掉落（黄山 15%，其余 8%）。
              </p>
            </div>
          )}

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
                <span className="paper-keychip paper-keychip--fixed">{formatKeyLabel(codes[activeEteruOrigIdx])}</span>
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
          </div>
        )}
      </aside>
    </div>
  );
}
