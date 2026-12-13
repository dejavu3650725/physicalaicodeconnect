import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronLeft, ChevronRight, Maximize, MousePointerClick, Pause, Play, RotateCcw, X, ZoomIn } from 'lucide-react';
import BlockCanvas from './BlockCanvas.jsx';
import KitIcon from './KitIcon.jsx';
import { getBlockDef, PLATFORMS } from '../blocks/engine.js';
import { prepSteps, ENTRY_AI_ALL } from '../lib/prep.js';
import { detectThinking, thColor, thOf } from '../lib/thinking.js';
import { CtTile } from './CtElements.jsx';

/**
 * 따라 조립 — 교실 큰 화면에 띄워 놓고 한 블록씩 같이 붙이는 화면.
 * 「스마트폰 습관 지킴이」 따라 붙이기 영상의 문법 그대로다:
 *   왼쪽 블록 꾸러미(지금 꺼낼 꾸러미가 켜진다) · 가운데 작업 공간(블록이 하나씩 붙는다)
 *   · 아래 한 줄 안내(어느 꾸러미에서 무엇을 꺼내 어디에 붙이는지) · 묶음이 끝나면 "여기까지 따라 해요"
 *   · 끝나면 "오늘 내가 해낸 것".
 * 맨 앞에는 '준비 걸음'이 온다 — 변수 만들기, 인공지능 블록 불러오기, 교구 연결처럼 꾸러미에 블록이 생기게 하는 일 (lib/prep.js).
 * 블록은 그림이 아니라 설계 결과 그대로다. 화면을 누르거나 → · 스페이스로 다음 블록, ← 이전, Esc 닫기.
 */

const reduced = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return true; } };
const clean = (s) => { let t = String(s || '').replace(/▼/g, ''); for (let k = 0; k < 4; k += 1) t = t.replace(/\(([^()]*)\)/g, '$1'); return t.replace(/\s+/g, ' ').trim(); };
const short = (s, n = 22) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

const slotKeys = (def) => (def?.tpl?.match(/%([A-Z_0-9]+)/g) || []).map((k) => k.slice(1));
/** 칸에 끼운 블록을 뺀 껍데기 (꺼낸 블록 칸·빈 칸 표시용) */
const shell = (b) => ({ ...b, params: Object.fromEntries(Object.entries(b.params || {}).map(([k, v]) => [k, v && typeof v === 'object' ? undefined : v])), children: undefined, elseChildren: undefined, _now: false });

/** 블록 한 개의 이름 — 칸에 끼운 블록은 빈 칸 기호(육각형 ◇ · 동그라미 ○)로 */
function plain(platformKey, b) {
  const def = getBlockDef(platformKey, b.type);
  if (!def) return b.type;
  const t = def.tpl.replace(/%([A-Z_0-9]+)/g, (_, key) => {
    const pdef = def.params?.[key]; const v = b.params?.[key];
    if (!pdef) return '';
    if (pdef.kind === 'dropdown') return (pdef.options?.find((o) => o[1] === v) || [v ?? pdef.def])[0];
    if (v && typeof v === 'object') return pdef.kind === 'boolean' || getBlockDef(platformKey, v.type)?.shape === 'boolean' ? '◇' : '○';
    if (pdef.kind === 'boolean') return '◇';
    return String(v ?? pdef.def ?? '○');
  });
  return t.replace(/▼/g, '').replace(/\s+/g, ' ').trim();
}

/**
 * 조립도 → 붙이는 순서. 문장 블록을 붙인 다음, 그 블록의 칸에 끼우는 블록(판단·계산·자료·센서 값)도 한 걸음씩.
 * 그래야 아이들이 "이 육각형은 판단 꾸러미, 이 동그라미는 자료 꾸러미"를 색으로 짝지을 수 있다.
 */
export function followSteps(platformKey, blocks) {
  const colors = PLATFORMS[platformKey]?.colors || {};
  const out = [];
  const meta = (b) => { const def = getBlockDef(platformKey, b.type); return { def, cat: colors[def?.cat]?.label || '', catKey: def?.cat || '', color: colors[def?.cat]?.fill || '#64748b', shape: def?.shape || 'stack' }; };
  const slots = (b, depth) => {
    const def = getBlockDef(platformKey, b.type);
    for (const key of slotKeys(def)) {
      const v = b.params?.[key];
      if (!v || typeof v !== 'object') continue;
      const m = meta(v);
      out.push({ depth, text: plain(platformKey, v), ...m, node: v, where: 'slot', hex: m.shape === 'boolean', anchor: plain(platformKey, b) });
      slots(v, depth);
    }
  };
  const walk = (list, depth, parent, branch) => {
    (list || []).forEach((b, i) => {
      const prev = i > 0 ? list[i - 1] : null;
      out.push({
        depth, text: plain(platformKey, b), ...meta(b), node: b,
        where: !parent ? 'top' : i === 0 ? (branch === 'else' ? 'else' : 'in') : 'under',
        anchor: !parent ? '' : i === 0 ? plain(platformKey, parent) : plain(platformKey, prev),
      });
      slots(b, depth);
      if (b.children?.length) walk(b.children, depth + 1, b, 'in');
      if (b.elseChildren?.length) walk(b.elseChildren, depth + 1, b, 'else');
    });
  };
  walk(blocks, 0, null, '');
  return out;
}

/** 처음 count 걸음만 남긴 조립도 (아직 안 끼운 칸은 비워 둔다). 마지막에 붙인 블록에 _now 표시 */
export function takeTree(platformKey, blocks, count) {
  const st = { i: 0 };
  const fill = (b) => {
    const def = getBlockDef(platformKey, b.type);
    const params = { ...(b.params || {}) };
    for (const key of slotKeys(def)) {
      const v = params[key];
      if (!v || typeof v !== 'object') continue;
      if (st.i >= count) { params[key] = undefined; continue; }
      st.i += 1;
      const now = st.i === count;
      params[key] = { ...v, _now: now, params: fill(v) };
    }
    return params;
  };
  const walk = (list) => {
    const out = [];
    for (const b of list || []) {
      if (st.i >= count) break;
      st.i += 1;
      const copy = { ...b, _now: st.i === count };
      copy.params = fill(b);
      if (b.children) copy.children = walk(b.children);
      if (b.elseChildren) copy.elseChildren = walk(b.elseChildren);
      out.push(copy);
    }
    return out;
  };
  return walk(blocks);
}

/** 이 조립도에 쓰인 꾸러미와 개수 (칸에 끼운 블록까지) — 색 짝짓기 표시용 */
export function usedCats(platformKey, blocks) {
  const colors = PLATFORMS[platformKey]?.colors || {};
  const count = {};
  followSteps(platformKey, blocks).forEach((s) => { if (s.catKey) count[s.catKey] = (count[s.catKey] || 0) + 1; });
  return Object.keys(colors).filter((k) => count[k]).map((k) => ({ key: k, label: colors[k].label, fill: colors[k].fill, n: count[k] }));
}

/** 꾸러미 색 짝짓기 줄 */
export function CatLegend({ platformKey, blocks, className = '' }) {
  const cats = useMemo(() => usedCats(platformKey, blocks), [platformKey, blocks]);
  return (
    <ul className={`cat-legend ${className}`} aria-label="이 조립도에 쓰인 블록 꾸러미">
      {cats.map((c, i) => <li key={c.key} style={{ '--c': c.fill, '--i': i }}><i />{c.label}<b>{c.n}</b></li>)}
    </ul>
  );
}

/** 쉬어 가는 곳 — 안쪽 묶음(반복·조건)을 채우고 나오는 자리, '아니면' 칸으로 넘어가는 자리 */
function restPoints(steps) {
  const set = new Set();
  steps.forEach((s, i) => { const next = steps[i + 1]; if (next && s.depth >= 2 && (next.depth < s.depth || next.where === 'else')) set.add(i + 1); });
  return set;
}

const CT_LINE = {
  순차: ['순서대로 명령했어요', '위에서 아래로 한 줄씩 실행돼요'],
  반복: ['반복 구조를 만들었어요', '같은 일을 여러 번, 또는 계속 해요'],
  조건: ['선택 구조를 만들었어요', '조건에 따라 다른 일을 해요'],
  변수: ['변수에 값을 담았어요', '상자에 넣고 꺼내 썼어요'],
  센서: ['센서 값을 읽었어요', '주변을 살피고 판단해요'],
  인공지능: ['인공지능 블록을 썼어요', '인식한 결과로 움직여요'],
};

/**
 * 준비 걸음 한 장 — 세 칸으로: ① 어느 꾸러미에서 무엇을 누르나 ② 무엇을 쓰거나 고르나 ③ 그러면 꾸러미에 생기는 블록.
 * 도구의 화면을 베낀 그림이 아니라, 누를 곳만 알려 주는 그림이다. ③ 의 블록은 이 조립도에 실제로 쓰인 블록이다.
 */
function PrepStage({ platformKey, step, index, total }) {
  const picking = step.kind === 'ai';
  const allPicks = picking ? [...ENTRY_AI_ALL, ...step.picks.filter((x) => !ENTRY_AI_ALL.includes(x))] : [];
  return (
    <div className="fp-prep" style={{ '--c': step.color }}>
      <p className="fp-kicker">블록을 붙이기 전에 · 준비 {index} / {total}</p>
      <h2>{step.title}</h2>
      <ol className="fp-prep-row">
        <li style={{ '--i': 0 }}>
          <span className="fp-prep-n">1</span>
          <p className="fp-prep-t"><b>{step.where}</b> 꾸러미를 열고 눌러요</p>
          <div className="fp-prep-art">
            <span className="fp-prep-cat"><i />{step.where}</span>
            <span className="fp-prep-btn">{step.press}<MousePointerClick className="fp-prep-tap" aria-hidden="true" /></span>
          </div>
        </li>
        <li style={{ '--i': 1 }}>
          <span className="fp-prep-n">2</span>
          <p className="fp-prep-t">{step.kind === 'variable' ? '이름을 조립도와 똑같이 써요' : step.kind === 'connect' ? '교구를 고르고 연결해요' : picking ? '쓸 것을 골라 불러와요' : step.kind === 'model' ? '분류 이름을 만들고 학습시켜요' : '모델을 연결해요'}</p>
          <div className="fp-prep-art">
            {step.kind === 'variable' && step.names.slice(0, 4).map((name, k) => (
              <span key={name} className="fp-prep-field" style={{ '--k': k }}><em>변수 이름</em><b style={{ '--len': [...name].length }}>{name}</b><Check className="w-4 h-4" strokeWidth={3} aria-hidden="true" /></span>
            ))}
            {step.kind === 'variable' && step.names.length > 4 && <span className="fp-prep-more">그리고 {step.names.slice(4).join(', ')}</span>}
            {picking && <span className="fp-prep-picks">{allPicks.map((x) => <i key={x} className={step.picks.includes(x) ? 'on' : ''}>{step.picks.includes(x) && <Check className="w-3.5 h-3.5" strokeWidth={3} aria-hidden="true" />}{x}</i>)}</span>}
            {(step.kind === 'model' || step.kind === 'ext') && step.names.slice(0, 3).map((name, k) => (
              <span key={name} className="fp-prep-field" style={{ '--k': k }}><em>{step.kind === 'model' ? '분류 이름' : '이름'}</em><b style={{ '--len': [...name].length }}>{name}</b><Check className="w-4 h-4" strokeWidth={3} aria-hidden="true" /></span>
            ))}
            {(step.kind === 'model' || step.kind === 'ext') && step.names.length > 3 && <span className="fp-prep-more">그리고 {step.names.slice(3).join(', ')}</span>}
            {step.kind === 'connect' && <span className="fp-prep-link"><i /><i /><i /><b>연결 성공</b></span>}
          </div>
        </li>
        <li style={{ '--i': 2 }}>
          <span className="fp-prep-n">3</span>
          <p className="fp-prep-t">그러면 꾸러미에 <b>블록이 생겨요</b></p>
          <div className="fp-prep-art fp-prep-blocks"><BlockCanvas platformKey={platformKey} blocks={step.sample} compact showCategory={false} animate={false} /></div>
        </li>
      </ol>
      <p className="fp-prep-note">{step.note}</p>
    </div>
  );
}

export default function FollowPlayer({ platformKey, blocks, title = '', levelName = '', goal = '', concepts = [], tryThis = '', hardware = null, onClose }) {
  const steps = useMemo(() => followSteps(platformKey, blocks), [platformKey, blocks]);
  const rests = useMemo(() => restPoints(steps), [steps]);
  const preps = useMemo(() => prepSteps(platformKey, blocks, hardware), [platformKey, blocks, hardware]);
  const P = preps.length;
  const B = steps.length; // 붙일 블록 수
  const n = P + B; // 준비 걸음 + 블록
  const [at, setAt] = useState(0); // 지나온 걸음 수. 0 = 시작 전, 1..P = 준비, P+1..n = 블록, n+1 = 해낸 것
  const [auto, setAuto] = useState(false);
  const [rest, setRest] = useState(false); // 자동 재생이 쉬어 가는 중
  const [zoom, setZoom] = useState(1);
  const stage = useRef(null);
  const root = useRef(null);
  const [carry, setCarry] = useState(''); // '' | 'pick'(꾸러미로 간다) | 'drag'(블록을 끌고 온다)
  const [pos, setPos] = useState(null); // 커서 자리
  const lastAt = useRef(0);
  const plat = PLATFORMS[platformKey];
  const cats = useMemo(() => Object.entries(plat?.colors || {}).map(([key, c]) => ({ key, ...c })), [plat]);
  const used = useMemo(() => new Set(steps.map((s) => s.catKey)), [steps]);
  const prep = at >= 1 && at <= P ? preps[at - 1] : null;
  const cur = at > P && at <= n ? steps[at - P - 1] : null;
  const done = at > n;
  const bAt = Math.max(0, Math.min(at - P, B)); // 붙인 블록 수
  const tree = useMemo(() => takeTree(platformKey, blocks, bAt), [platformKey, blocks, bAt]);
  const drawer = useMemo(() => (cur ? [shell(cur.node)] : []), [cur]);

  const next = useCallback(() => { setRest(false); setAt((v) => Math.min(n + 1, v + 1)); }, [n]);
  const prev = useCallback(() => { setRest(false); setAuto(false); setAt((v) => Math.max(0, v - 1)); }, []);

  // 자동 재생 — 묶음이 끝나는 자리에서 멈춰 기다린다
  useEffect(() => {
    if (!auto || rest || at > n) return undefined;
    if (at > P && rests.has(at - P)) { setRest(true); return undefined; }
    if (P > 0 && at === P) { const w = setTimeout(() => setRest(true), 6500); return () => clearTimeout(w); } // 준비가 끝나면 다 같이 확인하고 넘어간다
    if (at === n) { setAuto(false); return undefined; }
    const t = setTimeout(() => setAt((v) => Math.min(n, v + 1)), at === 0 ? 700 : at <= P ? 6500 : 2400);
    return () => clearTimeout(t);
  }, [auto, rest, at, n, rests, P]);

  // 방금 붙인 블록이 화면 가운데로
  useEffect(() => {
    const el = stage.current?.querySelector('.bk-now');
    if (el) el.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'center', inline: 'nearest' });
    else if (stage.current) stage.current.scrollTop = 0;
  }, [at, zoom]);

  // 커서가 꾸러미에서 블록을 꺼내 끌고 와 붙인다 — 영상의 "마우스를 따라" 그대로.
  // 앞으로 한 칸 갈 때만, 넓은 화면에서만. 끌고 오는 동안 새 블록은 자리만 잡고 숨어 있다가 도착하면 붙는다.
  useEffect(() => {
    const forward = at === lastAt.current + 1; lastAt.current = at;
    if (!forward || at <= P || at > n || reduced() || window.innerWidth < 760) { setCarry(''); setPos(null); return undefined; }
    const center = (el, dx = 0.5, dy = 0.5) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width * dx, y: r.top + r.height * dy }; };
    setCarry('pick');
    const t0 = setTimeout(() => { const li = root.current?.querySelector('.fp-side li.on'); if (li) setPos(center(li, 0.55, 0.6)); }, 30);
    const t1 = setTimeout(() => { const el = stage.current?.querySelector('.bk-now'); if (el) { const r = el.getBoundingClientRect(); setPos({ x: r.left + 26, y: r.top + r.height * 0.55 }); } setCarry('drag'); }, 520);
    const t2 = setTimeout(() => setCarry(''), 1060);
    return () => { clearTimeout(t0); clearTimeout(t1); clearTimeout(t2); };
  }, [at, n, P]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') { onClose?.(); return; }
      if (e.target instanceof HTMLElement && ['BUTTON', 'INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) && e.key === ' ') return;
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter') { e.preventDefault(); next(); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
    };
    window.addEventListener('keydown', onKey);
    const old = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = old; try { if (document.fullscreenElement) document.exitFullscreen(); } catch { /* 무시 */ } };
  }, [next, prev, onClose]);

  const guide = !cur ? null
    : cur.where === 'top' ? <>작업 공간에 꺼내 놓아요</>
      : cur.where === 'in' ? <><b>「{short(cur.anchor)}」</b> 안에 넣어요</>
        : cur.where === 'else' ? <><b>「{short(cur.anchor)}」</b>의 <b>아니면</b> 칸에 넣어요</>
          : cur.where === 'slot' ? <><b>「{short(cur.anchor)}」</b>의 <b>{cur.hex ? '육각형 칸' : '동그란 칸'}</b>에 쏙 끼워요</>
          : <><b>「{short(cur.anchor)}」</b> 아래에 붙여요</>;
  // 오늘 쓴 사고 — 조립도에서 가려낸 요소 가운데 두드러진 넷. 가려낸 것이 없으면 설계가 적어 준 개념 낱말을 쓴다.
  const thinks = useMemo(() => detectThinking(platformKey, blocks).slice(0, 4), [platformKey, blocks]);
  const lines = thinks.length ? [] : (concepts || []).map((c) => CT_LINE[c] || [`${c}을(를) 써 봤어요`, '']).slice(0, 4);

  // 카드 안에서 열려도 화면 전체를 덮도록 body 에 직접 붙인다 (조상에 transform 이 있으면 fixed 가 갇힌다)
  return createPortal(
    <div ref={root} className={`fp ${carry ? 'fp-carry' : ''}`} role="dialog" aria-modal="true" aria-label="따라 조립" style={{ '--kit': hardware?.color || '#8ad000' }}>
      {/* 왼쪽 — 블록 꾸러미 */}
      <aside className="fp-side" aria-hidden={done}>
        <p className="fp-side-h">블록 꾸러미</p>
        <ul>
          {cats.map((c) => (
            <li key={c.key} className={`${(cur || prep)?.catKey === c.key ? 'on' : ''} ${used.has(c.key) || preps.some((x) => x.catKey === c.key) ? '' : 'off'}`} style={{ '--c': c.fill }}><i />{c.label}</li>
          ))}
        </ul>
        <div className="fp-drawer">
          <p>꺼낸 블록</p>
          <div key={at} className="fp-drawer-in">{cur && <BlockCanvas platformKey={platformKey} blocks={drawer} compact showCategory={false} animate={false} />}</div>
        </div>
        <div className="fp-brand">{hardware && <KitIcon id={hardware.id} size={26} color={hardware.color} />}<span><b>{hardware?.name || plat?.tool}</b><em>{plat?.tool} · 따라 조립</em></span></div>
      </aside>

      {/* 가운데 — 작업 공간 */}
      <section className="fp-main">
        <header className="fp-top">
          <span className="fp-title"><b>{levelName}</b>{title ? ` · ${title}` : ''}</span>
          <span className="fp-tools">
            <button type="button" onClick={() => setZoom((z) => (z >= 1.6 ? 1 : z + 0.3))} title="블록 크기 바꾸기"><ZoomIn className="w-4 h-4" /> {Math.round(zoom * 100)}%</button>
            <button type="button" onClick={() => { setRest(false); setAuto((v) => !v); if (at > n) setAt(0); }} aria-pressed={auto}>{auto ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />} {auto ? '멈춤' : '자동으로 넘기기'}</button>
            <button type="button" onClick={() => { try { if (document.fullscreenElement) document.exitFullscreen(); else root.current?.requestFullscreen?.(); } catch { /* 전체 화면을 못 쓰는 기기 */ } }} title="전체 화면 (프로젝터·전자칠판)" aria-label="전체 화면"><Maximize className="w-4 h-4" /></button>
            <button type="button" onClick={onClose} aria-label="닫기" title="닫기 (Esc)"><X className="w-4 h-4" /></button>
          </span>
        </header>

        {!done ? (
          <>
            <div className="fp-stage" ref={stage} onClick={next} role="button" tabIndex={-1} aria-label="화면을 누르면 다음 블록">
              {at === 0 ? (
                <div className="fp-start">
                  <p className="fp-kicker">{plat?.tool}으로 만드는 {hardware?.name || ''}</p>
                  <h2>화면을 따라<br /><mark>블록을 붙여요</mark></h2>
                  {goal && <p className="fp-goal">{goal}</p>}
                  <p className="fp-hint">{P > 0 ? `준비 ${P}가지 · ` : ''}블록 {B}개 · 화면을 누르면 시작해요</p>
                </div>
              ) : prep ? (
                <PrepStage key={at} platformKey={platformKey} step={prep} index={at} total={P} />
              ) : (
                <div className="fp-canvas" style={{ zoom }}><BlockCanvas platformKey={platformKey} blocks={tree} showCategory={false} animate={false} /></div>
              )}
              {rest && <span className="fp-rest">{at === P && P > 0 ? '준비 끝! 다 됐으면 화면을 눌러요' : '여기까지 따라 해요 · 화면을 누르면 계속'}</span>}
              {at === n && !rest && <span className="fp-rest ok">다 붙였어요! · 화면을 누르면 마무리</span>}
            </div>
            <footer className="fp-bar">
              <button type="button" className="fp-nav" onClick={prev} disabled={at === 0} aria-label="이전 블록"><ChevronLeft className="w-5 h-5" /></button>
              <p className="fp-say" aria-live="polite">
                {prep
                  ? <><i style={{ background: prep.color }} /><span><b className="fp-cat" style={{ color: prep.color }}>{prep.where}</b> 꾸러미에서 <b>「{prep.press}」</b>{prep.kind === 'connect' ? '를 눌러 교구를 연결해요' : prep.kind === 'variable' ? <>를 눌러 변수 <b>{prep.names.map((x) => `「${x}」`).join(', ')}</b>{prep.names.length > 1 ? '를 하나씩' : '를'} 만들어요</> : <>를 눌러요. {prep.write}</>}</span></>
                  : cur
                  ? <><i style={{ background: cur.color }} /><span><b style={{ color: cur.color === '#64748b' ? '#fff' : undefined }} className="fp-cat">{cur.cat || '블록'}</b> 꾸러미에서 <b>「{short(cur.text, 30)}」</b> 블록을 꺼내 {guide}</span></>
                  : <><i style={{ background: '#a3e635' }} /><span>{plat?.tool}을 열고 새 작품을 준비해요. 준비되면 화면을 눌러요.</span></>}
              </p>
              <span className="fp-count">{prep ? `준비 ${at} / ${P}` : `블록 ${bAt} / ${B}`}</span>
              <button type="button" className="fp-nav go" onClick={next} aria-label="다음 블록"><ChevronRight className="w-5 h-5" /></button>
            </footer>
            <div className="fp-progress" aria-hidden="true"><i style={{ width: `${(Math.min(at, n) / Math.max(1, n)) * 100}%` }} /></div>
          </>
        ) : (
          <div className="fp-done">
            <p className="fp-kicker">{levelName}{title ? ` · ${title}` : ''}</p>
            <h2>오늘 <mark>내가 해낸 것</mark></h2>
            {goal && <p className="fp-goal">{goal}</p>}
            {thinks.length > 0 && (
              <>
                <p className="fp-think-h">오늘 쓴 사고</p>
                <ul className="fp-thinks">
                  {thinks.map((x, i) => { const d = thOf(x.k); return (
                    <li key={x.k} style={{ '--i': i, '--c': thColor(x.k) }}><CtTile k={x.k} size="lg" /><div><b>{d.kid}</b><em>{d.ko} · {x.why}</em></div></li>
                  ); })}
                </ul>
              </>
            )}
            <ul className="fp-wins">
              <li style={{ '--i': thinks.length }}><span><Check className="w-5 h-5" strokeWidth={3} /></span><div><b>블록 {B}개를 붙였어요</b><em>{plat?.tool}에 실제로 있는 블록만 썼어요</em></div></li>
              {lines.map(([a, b], i) => <li key={a} style={{ '--i': i + 1 }}><span><Check className="w-5 h-5" strokeWidth={3} /></span><div><b>{a}</b>{b && <em>{b}</em>}</div></li>)}
            </ul>
            {tryThis && <p className="fp-more"><b>한 걸음 더</b>{tryThis}</p>}
            <div className="fp-done-btns">
              <button type="button" onClick={() => { setAuto(false); setAt(0); }}><RotateCcw className="w-4 h-4" /> 처음부터 다시</button>
              <button type="button" className="go" onClick={onClose}>조립도로 돌아가기</button>
            </div>
          </div>
        )}
      </section>
      {pos && !done && at > P && (
        <div className={`fp-cursor ${carry}`} style={{ transform: `translate(${pos.x}px, ${pos.y}px)` }} aria-hidden="true">
          <svg viewBox="0 0 24 24" width="30" height="30"><path d="M5 3l14 8.2-6.2 1.5L9.6 19 5 3z" fill="#0b1220" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" /></svg>
          {cur && <span style={{ background: cur.color }}>{short(cur.text, 16)}</span>}
        </div>
      )}
    </div>,
    document.body,
  );
}
