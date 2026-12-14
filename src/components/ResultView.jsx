import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import KitIcon, { KitTile, LevelBars } from './KitIcon.jsx';
import { Layers, Code2, ListOrdered, Settings2, MessageSquareText, Lightbulb, Send, CheckCircle2, AlertTriangle, Globe2, ArrowRightLeft, Printer, RefreshCw, ShieldCheck, Maximize2, Minimize2, Play, ChevronLeft, ChevronRight, PartyPopper } from 'lucide-react';
import BlockCanvas from './BlockCanvas.jsx';
import FollowPlayer, { CatLegend } from './FollowPlayer.jsx';
import { canSim } from './Sim.jsx';
import { Bot } from 'lucide-react';
import CodePanel from './CodePanel.jsx';
import ShareBar from './ShareBar.jsx';
import { blockCaption, compileTree, countBlocks, getBlockDef, PLATFORMS } from '../blocks/engine.js';
import { LEVELS } from '../data/hardware.js';
import { prepSteps, prepLine } from '../lib/prep.js';
import { CtStrip, CtWatch } from './CtElements.jsx';
import { toGroundTest, GROUND_LEGEND } from '../lib/groundTest.js';
import { normalizeTree } from '../blocks/engine.js';
import { STAGES, hintsFor, warmupFor, ALGORITHM_PATTERN, ROLES } from '../lib/knowledge.js';
import { Route, ShieldAlert, ClipboardCheck, Puzzle, Users, Clock } from 'lucide-react';

function Rich({ text }) {
  if (!text) return null;
  return <>{String(text).split('**').map((t, i) => (i % 2 === 1 ? <strong key={i} className="bg-lime-100 text-lime-900 px-1 rounded">{t}</strong> : t))}</>;
}

function linearize(platformKey, blocks, depth = 0, out = []) {
  for (const b of blocks || []) {
    const def = getBlockDef(platformKey, b.type);
    out.push({ depth, text: blockCaption(platformKey, b).replace(/▼/g, ' ▾'), cat: PLATFORMS[platformKey].colors[def?.cat]?.label, color: PLATFORMS[platformKey].colors[def?.cat]?.fill });
    if (b.children?.length) linearize(platformKey, b.children, depth + 1, out);
    if (def?.shape === 'c_else') { out.push({ depth, text: '아니면', color: PLATFORMS[platformKey].colors[def?.cat]?.fill, cat: '' }); linearize(platformKey, b.elseChildren, depth + 1, out); }
  }
  return out;
}

export default function ResultView({ hardware, platformKey, result, onFeedback, onApplyFeedback, onSwapVariant, variantOptions, busyFeedback, onRegenerateLevel, busyLevel, readOnly = false }) {
  const [level, setLevel] = useState('standard');
  const [view, setView] = useState('block');
  const [userIdea, setUserIdea] = useState('');
  const [fb, setFb] = useState(null);
  const [fbView, setFbView] = useState('block');
  const lv = result.levels[level] || result.levels.basic;
  const [ground, setGround] = useState(false);
  // 휴대폰: 한 번에 한 구역만(아래 탭 바로 전환) · PC: 전부 펼치고 탭은 바로가기
  const [section, setSection] = useState('block');
  const [big, setBig] = useState(false); // 수업용 크게 보기(프로젝터)
  const [follow, setFollow] = useState(''); // '' | 'play'(따라 조립) | 'quiz'(스스로 도전)
  const barRef = useRef(null);
  const SECTIONS = [
    { key: 'block', label: '블록', icon: Layers },
    { key: 'explain', label: '해설', icon: MessageSquareText },
    { key: 'plan', label: '수업안', icon: Route },
    ...(onFeedback ? [{ key: 'idea', label: '아이디어', icon: Send }] : []),
  ];
  const goSection = (key) => {
    setSection(key);
    const wide = window.matchMedia('(min-width: 1024px)').matches;
    // 화면이 바뀐 뒤에 위치를 맞춘다
    setTimeout(() => { (wide ? document.getElementById('sec-' + key) : barRef.current)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 30);
  };
  const off = (key) => (section === key ? '' : 'sec-off');
  useEffect(() => {
    if (!big) return undefined;
    const onKey = (e) => e.key === 'Escape' && setBig(false);
    window.addEventListener('keydown', onKey); document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [big]);
  const isDrone = platformKey === 'entry-tory';
  const groundData = useMemo(() => (isDrone ? (() => { const g = toGroundTest(lv.blocks); return { ...g, blocks: normalizeTree(platformKey, g.blocks, []) }; })() : null), [isDrone, platformKey, lv.blocks]);
  const shown = ground && groundData ? groundData.blocks : lv.blocks;
  const steps = useMemo(() => linearize(platformKey, shown), [platformKey, shown]);
  const preps = useMemo(() => prepSteps(platformKey, shown, hardware), [platformKey, shown, hardware]);
  const printCode = useMemo(() => { try { const lang = PLATFORMS[platformKey].langs[0]; return { label: lang.label, code: compileTree(platformKey, shown || [], lang.key).code }; } catch { return null; } }, [platformKey, shown]);
  const unknown = (lv.issues || []).filter((i) => i.kind === 'unknown_block' || i.kind === 'unknown_value');
  const check = result.check?.[level];
  const L = LEVELS.find((l) => l.key === level);

  const askFeedback = async () => {
    if (!userIdea.trim() || !onFeedback) return;
    setFb(null);
    const r = await onFeedback({ levelKey: level, currentBlocks: lv.blocks, userIdea });
    if (r) setFb(r);
  };

  return (
    <section className="space-y-6 fade-up">
      {/* 헤더 */}
      <div className="card p-6 md:p-7 relative overflow-hidden">
        <div className="relative flex flex-col lg:flex-row lg:items-start justify-between gap-5">
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-2 flex-wrap">
              <span className="chip" style={{ background: hardware.color + '22', borderColor: hardware.color + '55', color: '#0f172a' }}><KitIcon id={hardware.id} size={16} color={hardware.color} /> {hardware.name}</span>
              <span className="chip">{PLATFORMS[platformKey].tool}</span>
              {variantOptions?.length > 1 && (
                <button onClick={onSwapVariant} className="chip hover:bg-slate-200 transition" title="햄스터 ↔ 햄스터S 블록으로 다시 설계"><ArrowRightLeft className="w-3.5 h-3.5" /> {variantOptions.find((v) => v.key === platformKey)?.label} 전환</button>
              )}
            </div>
            <h2 className="text-2xl md:text-3xl font-black tracking-tight">“{result.title}”</h2>
            <p className="text-slate-600 mt-2 font-medium leading-relaxed">{result.summary}</p>
            <p className="print-only mt-2 text-sm font-bold text-slate-700">인쇄 단계: {L?.full} · {PLATFORMS[platformKey].tool}{ground ? ' · 지상 테스트 버전' : ''}</p>
          </div>
        </div>
        {/* 수준별 단계 선택 — 수준별 수업의 핵심 */}
        <div className="relative mt-6 no-print">
          <div className="flex items-center gap-2 mb-2"><span className="text-[11px] font-black tracking-widest text-slate-600 uppercase shrink-0">수준별 단계 선택</span><span className="text-[11px] font-bold text-slate-500 hidden sm:inline">· 학생 수준에 맞는 단계를 고르면 블록·코드·수업 흐름이 함께 바뀝니다</span></div>
          <div className="grid grid-cols-3 gap-2 md:gap-3" role="tablist">
            {LEVELS.map((L, i) => {
              const on = level === L.key; const n = countBlocks(result.levels[L.key]?.blocks || []);
              return (
                <button key={L.key} role="tab" aria-selected={on} onClick={() => setLevel(L.key)}
                  className={`level-tab text-center sm:text-left min-w-0 !px-2 sm:!px-[.95rem] ${on ? 'on' : ''}`}
                  style={on
                    ? { borderColor: '#0b1220', background: '#0b1220', boxShadow: '0 18px 34px -18px rgba(11,18,32,.7), inset 0 -4px 0 #a3e635', color: '#fff' }
                    : { borderColor: '#e2e8f0', background: '#fff' }}>
                  <div className="hidden sm:flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-[11px] font-black" style={{ color: on ? '#a3e635' : '#64748b' }}><span className="w-5 h-5 rounded-full grid place-items-center text-[10px] font-black" style={{ background: on ? '#a3e635' : '#e2e8f0', color: on ? '#0b1220' : '#475569' }}>{i + 1}</span>{i + 1}단계</span>
                    <span className="text-[11px] font-bold hidden sm:inline-flex items-center gap-1" style={{ color: on ? 'rgba(255,255,255,.9)' : '#475569' }}>{result.check && (result.check[L.key]?.ok ? <ShieldCheck className="w-3.5 h-3.5" title="단계 규칙 통과" /> : <AlertTriangle className="w-3.5 h-3.5" title="단계 규칙 미충족" />)}{n} 블록</span>
                  </div>
                  <div className="sm:mt-2 flex flex-col sm:flex-row items-center gap-0.5 sm:gap-1.5 text-base sm:text-lg md:text-xl font-black whitespace-nowrap" style={{ color: on ? '#fff' : '#0f172a' }}><LevelBars level={L.key} size={18} /><span>{L.name}</span><span className="text-[11px] sm:text-xs md:text-sm font-bold truncate max-w-full" style={{ color: on ? 'rgba(255,255,255,.92)' : '#334155' }}><span className="hidden sm:inline">· </span>{L.sub}</span></div>
                  <p className="text-[12px] mt-1 leading-snug hidden md:block" style={{ color: on ? 'rgba(255,255,255,.92)' : '#475569' }}>{L.desc}</p>
                </button>
              );
            })}
          </div>
        </div>
        {result.edgeCase && (
          <div className="relative mt-5 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm">
            <Route className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div><b className="text-amber-800">하드웨어 한계 돌파!</b> <span className="text-amber-900">"{result.edgeCase.wish}" → {result.edgeCase.workaround}</span></div>
          </div>
        )}
        <div className="relative mt-3 rounded-xl px-4 py-2.5 text-sm bg-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-extrabold text-slate-900">{L?.full} 목표</span>
            <span className="text-slate-700">{lv.goal}</span>
            <span className="ml-auto flex flex-wrap items-center gap-2">
              {check && (check.ok
                ? <span className="chip bg-white text-emerald-700 border-emerald-200"><ShieldCheck className="w-3.5 h-3.5" /> 단계 규칙 통과</span>
                : <span className="chip bg-white text-amber-700 border-amber-200"><AlertTriangle className="w-3.5 h-3.5" /> 규칙 미충족 {check.hard.length}</span>)}
              <span className="chip bg-white">{countBlocks(lv.blocks)} 블록</span>
              {onRegenerateLevel && !result.sample && !readOnly && (
                <button onClick={() => onRegenerateLevel(level)} disabled={!!busyLevel} className="chip bg-white hover:bg-slate-100 disabled:opacity-60 no-print" title="이 단계만 다른 구성으로 다시 설계">
                  <RefreshCw className={`w-3.5 h-3.5 ${busyLevel === level ? 'animate-spin' : ''}`} /> {busyLevel === level ? '다시 설계 중…' : '이 단계 다시 설계'}
                </button>
              )}
            </span>
          </div>
          {check && (check.hard.length > 0 || check.soft.length > 0) && (
            <ul className="mt-2 space-y-0.5 text-[12px] text-slate-600 no-print">
              {check.hard.map((t, i) => <li key={'h' + i} className="flex gap-1.5"><AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" /><span>{t}</span></li>)}
              {check.soft.map((t, i) => <li key={'s' + i} className="flex gap-1.5"><Lightbulb className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" /><span>{t}</span></li>)}
            </ul>
          )}
        </div>
        <div className="relative mt-4 pt-3 border-t border-slate-100"><ShareBar result={{ ...result, hwId: result.hwId || hardware.id, platformKey }} level={level} /></div>
      </div>

      {/* 고정 바 — 어디서든 단계 전환 + 구역 이동 */}
      <div ref={barRef} className="result-bar no-print">
        <div className="seg" role="tablist" aria-label="수준별 단계">
          {LEVELS.map((x) => <button key={x.key} role="tab" aria-selected={level === x.key} className={level === x.key ? 'on' : ''} onClick={() => setLevel(x.key)} style={level === x.key ? { color: x.color } : undefined}><LevelBars level={x.key} size={13} /> {x.name}</button>)}
        </div>
        <div className="hidden lg:flex items-center gap-1 ml-auto">
          {SECTIONS.map((x) => <button key={x.key} onClick={() => goSection(x.key)} className="chip hover:bg-slate-200 !bg-transparent !border-transparent"><x.icon className="w-3.5 h-3.5" /> {x.label}</button>)}
        </div>
        <span className="lg:hidden ml-auto text-xs font-bold text-slate-600 truncate">{SECTIONS.find((x) => x.key === section)?.label}</span>
      </div>

      {follow && <FollowPlayer key={follow} startAt={follow} platformKey={platformKey} blocks={shown} title={result.title} levelName={LEVELS.find((x) => x.key === level)?.name || ''} goal={lv.goal} concepts={lv.ctConcepts} tryThis={lv.tryThis} hardware={hardware} onClose={() => setFollow('')} />}
      <div className="result-grid grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* 블록/코드 */}
        <BigPortal on={big}>
        <div id="sec-block" className={`lg:col-span-3 card p-5 md:p-6 flex flex-col scroll-mt-36 ${off('block')} ${big ? 'big-view' : ''}`} role={big ? 'dialog' : undefined} aria-modal={big ? 'true' : undefined} aria-label={big ? '블록 조립도 크게 보기' : undefined}>
          <div className={`blk-head border-b border-slate-100 pb-3 mb-4 ${big ? 'big-head' : ''}`}>
            <h3 className="font-extrabold text-slate-800 flex items-center gap-2"><Layers className="w-5 h-5 text-lime-600" /> {PLATFORMS[platformKey].tool} 블록 조립도</h3>
            {big
              ? <button onClick={() => setBig(false)} className="big-close no-print" title="닫기 (Esc)"><Minimize2 className="w-4 h-4" /> 원래 크기로</button>
              : <button onClick={() => setBig(true)} className="chip hover:bg-slate-200 no-print" title="프로젝터·전자칠판용 큰 화면 (Esc로 닫기)"><Maximize2 className="w-3.5 h-3.5" /> 크게 보기</button>}
            <div className="blk-tools">
            <div className="seg no-print">
              <button className={view === 'block' ? 'on' : ''} onClick={() => setView('block')}>블록</button>
              <button className={view === 'steps' ? 'on' : ''} onClick={() => setView('steps')}><ListOrdered className="w-4 h-4 inline -mt-0.5" /> 조립 순서</button>
              <button className={view === 'code' ? 'on' : ''} onClick={() => setView('code')}><Code2 className="w-4 h-4 inline -mt-0.5" /> 텍스트 코드</button>
            </div>
            {big && <div className="seg">{LEVELS.map((x) => <button key={x.key} className={level === x.key ? 'on' : ''} onClick={() => setLevel(x.key)}><LevelBars level={x.key} size={13} /> {x.name}</button>)}</div>}
              <span className="blk-acts no-print">
            <button onClick={() => setFollow('play')} className="btn btn-dark !py-2 !px-3.5 text-sm no-print" title="한 블록씩 따라 붙이고, 돌려 보고, 스스로 고쳐요"><Play className="w-4 h-4" /> 따라 조립</button>
            <button onClick={() => setFollow('quiz')} className="btn btn-ghost !py-2 !px-3.5 text-sm no-print" title="빈칸 · 틀린 블록 찾기 · 순서 맞추기 — 혼자서 풀고 바로 확인해요"><Puzzle className="w-4 h-4" /> 스스로 도전</button>
            {canSim(platformKey) && <button onClick={() => setFollow('sim')} className="btn btn-ghost !py-2 !px-3.5 text-sm no-print" title="교구에 올리기 전에 화면에서 먼저 돌려 봐요"><Bot className="w-4 h-4" /> 가상 주행</button>}
              </span>
            </div>
          </div>
          {isDrone && (
            <div className={`mb-3 rounded-2xl border p-3 text-sm no-print ${ground ? 'border-emerald-300 bg-emerald-50' : 'border-slate-200 bg-slate-50'}`}>
              <div className="flex flex-wrap items-center gap-2">
                <button onClick={() => setGround(!ground)} className="chip" style={ground ? { background: '#059669', color: '#fff', borderColor: 'transparent' } : { background: '#fff' }}>{ground ? '지상 테스트 버전 보는 중' : '지상 테스트 버전 보기'}</button>
                <span className="text-xs text-slate-600">{ground ? `비행 블록 ${groundData.replaced}개를 LED·부저 신호로 바꿨어요. 드론을 바닥에 둔 채 실행해 논리를 먼저 확인하세요(배터리 5분 아끼기).` : '비행 전에 바닥에서 LED·소리로 논리를 확인하는 버전. 배터리(5~6분)를 아끼고 안전해요.'}</span>
              </div>
              {ground && <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-600">{GROUND_LEGEND.map(([a, b]) => <span key={a}><b className="text-slate-800">{a}</b> → {b}</span>)}</div>}
            </div>
          )}
          {unknown.length > 0 && (
            <div className="mb-3 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 flex gap-2"><AlertTriangle className="w-4 h-4 shrink-0" /> 실제 {PLATFORMS[platformKey].tool}에 없는 블록 {unknown.length}개를 자동으로 제외했습니다: {[...new Set(unknown.map((u) => u.type))].join(', ')}</div>
          )}
          {view === 'block' && <CatLegend platformKey={platformKey} blocks={shown} className="mb-3" />}
          {view !== 'code' && preps.length > 0 && (
            <p className="prep-strip mb-3"><b>조립 전에 준비</b>{preps.map((x) => <span key={x.kind} style={{ '--c': x.color }}><i />{x.title}{prepLine(x) && <em>{prepLine(x)}</em>}</span>)}</p>
          )}
          {view === 'block' && <div className="big-zoom"><BlockCanvas key={level + (ground ? '-g' : '')} platformKey={platformKey} blocks={shown} /></div>}
          {view === 'steps' && <div className="big-zoom"><StepsView key={level + (ground ? '-g' : '')} steps={steps} /></div>}
          {view === 'code' && <CodePanel key={level + (ground ? '-g' : '')} platformKey={platformKey} blocks={shown} />}
          {view !== 'code' && printCode && (
            <div className="print-only mt-5">
              <h4 className="font-extrabold text-slate-800 mb-2">텍스트 코드 ({printCode.label})</h4>
              <pre className="text-[11px] leading-relaxed whitespace-pre-wrap border border-slate-300 rounded-xl p-3">{printCode.code}</pre>
            </div>
          )}
          <div className="mt-4 text-xs text-slate-500 flex items-center gap-2 no-print"><Printer className="w-4 h-4" /> 블록 조립도는 브라우저 인쇄(Ctrl+P)로 학생 활동지처럼 출력할 수 있어요.</div>
        </div>
        </BigPortal>

        {/* 우측: 해설·변수 */}
        <div id="sec-explain" className={`lg:col-span-2 space-y-5 scroll-mt-36 ${off('explain')}`}>
          <div className="card p-5 md:p-6 bg-[#f6fbea] border-lime-200">
            <h3 className="font-extrabold text-lime-900 flex items-center gap-2 mb-2"><MessageSquareText className="w-5 h-5 text-lime-600" /> 선생님의 사고력 쏙쏙 해설</h3>
            <p key={level} className="text-[15px] leading-relaxed text-lime-950 fade-up"><Rich text={lv.explanation} /></p>
            <CtStrip platformKey={platformKey} blocks={shown} />
            {lv.tryThis ? <div className="mt-4 flex gap-2 items-start text-sm bg-white/80 rounded-xl p-3 border border-lime-200"><Lightbulb className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" /><span><b>도전!</b> {lv.tryThis}</span></div> : null}
          </div>
          {result.variables?.length ? (
            <div className="card p-5 md:p-6">
              <h3 className="font-extrabold text-slate-800 flex items-center gap-2 mb-3"><Settings2 className="w-5 h-5 text-sky-500" /> 내 맘대로 변수 조작하기</h3>
              <div className="space-y-3">
                {result.variables.map((v, i) => (
                  <div key={i} className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
                    <div className="flex justify-between items-center mb-1"><span className="font-extrabold text-slate-800">{v.name}</span><span className="chip bg-sky-100 border-sky-200 text-sky-800">기본값 {String(v.value)}</span></div>
                    <p className="text-sm text-slate-600">{v.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
          {result.realWorld ? <div className="card-flat p-4 text-sm text-slate-700 flex gap-2"><Globe2 className="w-5 h-5 text-emerald-500 shrink-0" /><span><b>실생활 연결</b> · {result.realWorld}</span></div> : null}
        </div>
      </div>

      {/* 수업 흐름 — 교육청 피지컬 AI 설계 원리 기반 */}
      <div id="sec-plan" className={`scroll-mt-36 space-y-5 ${off('plan')}`}><CtWatch platformKey={platformKey} blocks={shown} /><LessonPlan hardware={hardware} level={level} plan={result.lessonPlan} pending={result.planPending} failed={result.planFailed} /></div>

      {/* 피드백 */}
      {onFeedback && (
        <div id="sec-idea" className={`card overflow-hidden scroll-mt-36 no-print ${off('idea')}`}>
          <div className="bg-[#0b1220] text-white p-5 md:p-6 flex items-center gap-3 relative overflow-hidden">
            <div className="bg-white/10 p-2.5 rounded-2xl"><Send className="w-6 h-6 text-lime-300" /></div>
            <div><h3 className="text-lg font-extrabold">나만의 번뜩이는 아이디어 더하기</h3><p className="text-slate-300 text-sm">현재 단계({LEVELS.find((l) => l.key === level)?.name}) 코드에 어떤 기능을 더할까요? 선생님 피드백과 함께 블록이 즉시 업데이트돼요.</p></div>
          </div>
          <div className="p-5 md:p-6 bg-slate-50/60 space-y-4">
            <textarea value={userIdea} onChange={(e) => setUserIdea(e.target.value)} className="input h-28 resize-none" placeholder={`예: ${hardware.id === 'microbit' ? '목표 걸음 수에 도달하면 친구에게 라디오로 알려주고 싶어요.' : hardware.id === 'tory' ? '착륙하기 전에 LED를 세 번 깜빡이며 소리도 나게 하고 싶어요.' : '장애물을 발견하면 멈추는 것뿐 아니라 LED를 빨갛게 켜고 경고음도 내고 싶어요.'}`} />
            <div className="flex justify-end"><button onClick={askFeedback} disabled={busyFeedback || !userIdea.trim()} className="btn btn-dark">{busyFeedback ? <><span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> 쌤이 읽어보는 중…</> : <><Send className="w-4 h-4" /> 선생님에게 피드백 받기</>}</button></div>
            {fb && (
              <div className="rounded-3xl border-2 border-emerald-200 bg-emerald-50 p-5 space-y-4 pop">
                <h4 className="font-extrabold text-emerald-800 flex items-center gap-2 text-lg"><CheckCircle2 className="w-6 h-6 text-emerald-600" /> 선생님 피드백</h4>
                <div className="grid md:grid-cols-2 gap-3">
                  <div className="bg-white rounded-2xl p-4 border border-emerald-100"><span className="chip bg-emerald-100 border-emerald-200 text-emerald-800 mb-2">잘한 점</span><p className="text-slate-700 leading-relaxed text-sm">{fb.strengths}</p></div>
                  <div className="bg-white rounded-2xl p-4 border border-amber-100"><span className="chip bg-amber-100 border-amber-200 text-amber-800 mb-2">더 해 볼 것</span><p className="text-slate-700 leading-relaxed text-sm">{fb.improvements}</p></div>
                </div>
                {fb.edgeCase ? <div className="text-sm bg-amber-50 border border-amber-200 rounded-xl p-3"><b>우회 아이디어</b> · {fb.edgeCase.workaround}</div> : null}
                {fb.changes?.length ? <ul className="text-sm text-emerald-900 list-disc pl-5 space-y-1">{fb.changes.map((c, i) => <li key={i}>{c}</li>)}</ul> : null}
                <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-4">
                  <div className="flex items-center justify-between flex-wrap gap-3">
                    <h4 className="font-extrabold text-slate-800 flex items-center gap-2">아이디어를 더한 알고리즘</h4>
                    <div className="flex gap-2 items-center">
                      <div className="seg"><button className={fbView === 'block' ? 'on' : ''} onClick={() => setFbView('block')}>블록</button><button className={fbView === 'code' ? 'on' : ''} onClick={() => setFbView('code')}>코드</button></div>
                      {onApplyFeedback && <button className="btn btn-primary !py-2 !px-3 text-xs" onClick={() => { onApplyFeedback(level, fb.blocks); setFb(null); setUserIdea(''); }}>이 버전을 {LEVELS.find((l) => l.key === level)?.name} 단계에 적용</button>}
                    </div>
                  </div>
                  {fbView === 'block' ? <BlockCanvas platformKey={platformKey} blocks={fb.blocks} /> : <CodePanel platformKey={platformKey} blocks={fb.blocks} />}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 휴대폰 아래 탭 바 — 결과를 보는 동안만 따라다님 */}
      <nav className="result-tabs no-print" aria-label="결과 구역">
        {SECTIONS.map((x) => (
          <button key={x.key} onClick={() => goSection(x.key)} aria-current={section === x.key ? 'true' : undefined} className={section === x.key ? 'on' : ''}>
            <x.icon className="w-5 h-5" /><span>{x.label}</span>
          </button>
        ))}
      </nav>
    </section>
  );
}

/** 크게 보기일 때는 카드 안이 아니라 body 에 직접 붙인다 — 조상에 transform 이 있으면 fixed 가 그 안에 갇혀 머리 줄 밑에 깔리고, 닫는 단추가 가려진다 */
function BigPortal({ on, children }) { return on ? createPortal(children, document.body) : children; }

/** 조립 순서 — 목록으로 보거나, 한 블록씩 따라 조립(진행 표시·완성 축하) */
function StepsView({ steps }) {
  const [at, setAt] = useState(-1); // -1: 전체 목록, 0..n-1: 따라 조립 중, n: 완성
  const n = steps.length; const following = at >= 0;
  const cur = useRef(null);
  useEffect(() => { if (following && at < n) cur.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [at, following, n]);
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-3 no-print">
        {!following
          ? <button onClick={() => setAt(0)} className="btn btn-dark !py-2 !px-3 text-sm"><Play className="w-4 h-4" /> 목록에서 하나씩 짚기</button>
          : <>
            <button onClick={() => setAt(Math.max(0, at - 1))} disabled={at === 0} className="btn btn-ghost !py-2 !px-3 text-sm" aria-label="이전 블록"><ChevronLeft className="w-4 h-4" /> 이전</button>
            <button onClick={() => setAt(Math.min(n, at + 1))} disabled={at >= n} className="btn btn-primary !py-2 !px-4 text-sm">{at >= n - 1 ? '완성!' : '다음 블록'} <ChevronRight className="w-4 h-4" /></button>
            <span className="text-sm font-black text-slate-700" aria-live="polite">{Math.min(at + 1, n)} / {n}</span>
            <button onClick={() => setAt(-1)} className="text-xs font-bold text-slate-500 underline ml-auto">전체 목록 보기</button>
            <div className="progress-bar basis-full"><div style={{ width: `${(Math.min(at + 1, n) / n) * 100}%` }} /></div>
          </>}
      </div>
      {following && at >= n && (
        <div className="rounded-2xl border-2 border-lime-300 bg-lime-50 p-4 mb-3 flex items-center gap-3 pop no-print"><PartyPopper className="w-7 h-7 text-lime-600 shrink-0" /><div><b className="text-lime-900">블록 {n}개 조립 완성!</b><p className="text-sm text-lime-900/80">이제 교구를 연결하고 실행해 보세요. 생각대로 움직이지 않으면 어느 블록에서 달라지는지 찾아봐요.</p></div></div>
      )}
      <ol className="space-y-1.5">
        {steps.map((s, i) => {
          const state = !following ? '' : i < at ? 'done' : i === at ? 'now' : 'todo';
          return (
            <li key={i} ref={state === 'now' ? cur : undefined} className={`step-row flex items-start gap-2 text-sm ${state}`} style={{ paddingLeft: s.depth * 22 }}>
              <span className="w-6 h-6 rounded-full text-white text-[11px] font-black grid place-items-center shrink-0" style={{ background: s.color }}>{state === 'done' ? '✓' : i + 1}</span>
              <span className="font-semibold text-slate-800 leading-6">{s.text}</span>
              {s.cat ? <span className="ml-auto text-[10px] font-bold text-slate-500 shrink-0 mt-1">{s.cat}</span> : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}


function LessonPlan({ hardware, level, plan, pending, failed }) {
  const hints = hintsFor(hardware.id);
  const warm = warmupFor(hardware.id, level);
  const stages = (plan?.stages?.length ? plan.stages : STAGES.map((s) => ({ key: s.key, title: s.name, minutes: s.key === 'making' ? 80 : 40, activities: [s.desc], teacherTip: '' }))).map((st) => ({ ...st, meta: STAGES.find((x) => x.key === st.key) || STAGES[1] }));
  const total = stages.reduce((a, s) => a + (Number(s.minutes) || 0), 0);
  return (
    <section className="card overflow-hidden">
      <div className="p-6 md:p-7 border-b border-slate-100 flex flex-wrap items-start gap-4 justify-between">
        <div>
          <h3 className="text-2xl font-black tracking-tight flex items-center gap-2"><Route className="w-6 h-6 text-lime-600" /> 학교자율시간 수업 흐름</h3>
          <p className="text-sm text-slate-500 mt-1">교육청 피지컬 AI 교육자료의 교수학습 설계 구조(4단계 · 센서→AI→판단→출력)를 이 프로젝트에 맞게 구체화했습니다.</p>
          {pending && <p className="mt-2 inline-flex items-center gap-2 text-xs font-bold text-slate-700 bg-slate-100 border border-slate-200 rounded-full px-3 py-1"><RefreshCw className="w-3.5 h-3.5 animate-spin" /> 이 프로젝트에 맞는 차시 계획을 작성하고 있어요… (아래는 기본 4단계 틀)</p>}
          {failed && !plan && <p className="mt-2 inline-flex items-center gap-2 text-xs font-bold text-amber-700 bg-amber-50 border border-amber-100 rounded-full px-3 py-1"><AlertTriangle className="w-3.5 h-3.5" /> 맞춤 차시 계획을 받지 못해 기본 4단계 틀을 보여드려요. 다시 설계하면 재시도됩니다.</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="chip"><Clock className="w-3.5 h-3.5" /> 총 {total}분 · {Math.round(total / 40)}차시</span>
          <span className="chip"><Users className="w-3.5 h-3.5" /> 3인 1모둠 · {ROLES.length}역할</span>
        </div>
      </div>
      {/* 시간 띠 — 네 단계가 전체 시간에서 차지하는 만큼 */}
      <div className="px-6 md:px-7 pt-6">
        <div className="time-band" role="img" aria-label={`전체 ${total}분: ${stages.map((st) => `${st.meta.name} ${st.minutes}분`).join(', ')}`}>
          {stages.map((st, i) => <span key={i} style={{ flexGrow: st.minutes || 1, '--i': i }}><b>{i + 1}</b><em>{st.minutes}분</em></span>)}
        </div>
      </div>
      <div className="p-6 md:p-7 !pt-4 grid lg:grid-cols-4 gap-4">
        {stages.map((st, i) => (
          <div key={i} className="rounded-3xl border border-slate-200 bg-white p-5 flex flex-col">
            <div className="flex items-center gap-3"><span className="step-num">{i + 1}</span><div><div className="font-black text-slate-800 leading-tight">{st.meta.name}</div><div className="text-[12px] font-bold text-slate-500">{st.minutes}분 · {Math.round((st.minutes || 0) / 40) || 1}차시</div></div></div>
            <h4 className="font-extrabold mt-4 text-slate-900">{st.title}</h4>
            <ul className="mt-2 space-y-1.5 text-sm text-slate-700 flex-1">{(st.activities || []).map((a, j) => <li key={j} className="flex gap-2"><span className="mt-[.55em] w-1.5 h-1.5 rounded-full bg-lime-500 shrink-0" /><span>{a}</span></li>)}</ul>
            {st.teacherTip ? <p className="mt-3 text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-2.5"><b className="text-slate-900">교사 팁</b> · {st.teacherTip}</p> : null}
          </div>
        ))}
      </div>
      <div className="px-6 md:px-7 pb-7 grid md:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 text-sm"><b className="text-slate-900 flex items-center gap-1.5"><Puzzle className="w-4 h-4" /> 언플러그드 도입 · {warm.title}</b><p className="text-slate-700 mt-1.5 leading-relaxed">{warm.summary}</p></div>
        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 text-sm"><b className="text-slate-900 flex items-center gap-1.5"><Route className="w-4 h-4" /> 알고리즘 흐름</b><ul className="mt-1.5 space-y-1 text-slate-700">{(plan?.algorithmFlow?.length ? plan.algorithmFlow : ALGORITHM_PATTERN).map((a, i) => <li key={i}>{a}</li>)}</ul></div>
        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 text-sm"><b className="text-slate-900 flex items-center gap-1.5"><ClipboardCheck className="w-4 h-4" /> 평가 관점</b><ul className="mt-1.5 space-y-1 text-slate-700">{(plan?.assessment?.length ? plan.assessment : hints.assessment).slice(0, 5).map((a, i) => <li key={i}>• {a}</li>)}</ul></div>
        <div className="rounded-2xl bg-rose-50 border border-rose-100 p-4 text-sm"><b className="text-rose-800 flex items-center gap-1.5"><ShieldAlert className="w-4 h-4" /> 안전 지도</b><ul className="mt-1.5 space-y-1 text-slate-700">{(plan?.safety?.length ? plan.safety : hints.safety.length ? hints.safety : ['교구 충전·전원 상태 확인', '활동 공간 정리 및 안전 거리 확보']).slice(0, 5).map((a, i) => <li key={i}>• {a}</li>)}</ul>{(plan?.extensions?.length ? plan.extensions : hints.extensions).length ? <p className="mt-2 text-xs text-slate-500"><b>확장</b> · {(plan?.extensions?.length ? plan.extensions : hints.extensions).slice(0, 2).join(' / ')}</p> : null}</div>
      </div>
    </section>
  );
}
