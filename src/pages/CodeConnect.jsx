import React, { useEffect, useMemo, useRef, useState } from 'react';
import KitIcon, { KitTile, LevelBars } from '../components/KitIcon.jsx';
import { Bot, Sparkles, AlertTriangle, Eye, LayoutTemplate, X, Check } from 'lucide-react';
import { HARDWARE, HARDWARE_MAP } from '../data/hardware.js';
import { TEMPLATES } from '../lib/knowledge.js';
import { SAMPLES } from '../data/samples.js';
import { designProject, feedbackAndUpdate, regenerateLevel, aiMode } from '../lib/ai.js';
import { normalizeTree } from '../blocks/engine.js';
import { checkLevels } from '../lib/levelRules.js';
import ResultView from '../components/ResultView.jsx';
import SpecCard from '../components/SpecCard.jsx';

// 기다리는 동안 AI가 하는 일을 순서대로 보여준다(시간 기준 안내 — 마지막 단계에서 결과를 기다림)
const LOADING_MSGS = ['교구 사양서 펼치기', '카탈로그에서 실제 블록만 고르기', '기초·기본·심화 3단계로 나누기', '선생님 해설 쓰기', '블록 규칙 검사 · 코드 변환'];

export default function CodeConnect({ route }) {
  const initialHw = HARDWARE_MAP[route.query.hw] ? route.query.hw : 'hamster';
  const [hwId, setHwId] = useState(initialHw);
  const hw = HARDWARE_MAP[hwId];
  const [platformKey, setPlatformKey] = useState(hw.defaultPlatform);
  const [idea, setIdea] = useState(route.query.idea || '');
  const [extra, setExtra] = useState('');
  const [busy, setBusy] = useState(false);
  const [busyFb, setBusyFb] = useState(false);
  const [busyLevel, setBusyLevel] = useState(null);
  const [msgIdx, setMsgIdx] = useState(0);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(''); // 결과가 있는 상태에서 생긴 부분 오류(피드백·단계 재설계 등)
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 7000); return () => clearTimeout(t); }, [toast]);
  const [result, setResult] = useState(null);
  const [showAdv, setShowAdv] = useState(false);
  const resultRef = useRef(null);
  const busyRef = useRef(null);
  useEffect(() => { if (busy) setTimeout(() => busyRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60); }, [busy]);
  useEffect(() => { if (result && resultRef.current) setTimeout(() => resultRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80); }, [result?.title, result?.sample]);

  useEffect(() => { setPlatformKey(HARDWARE_MAP[hwId].defaultPlatform); }, [hwId]);
  useEffect(() => { if (!busy) return undefined; setMsgIdx(0); const t = setInterval(() => setMsgIdx((i) => Math.min(i + 1, LOADING_MSGS.length - 1)), 1600); return () => clearInterval(t); }, [busy]);
  // 뒤로 가기: 결과 화면에서는 사이트를 떠나지 않고 입력 화면으로 돌아온다
  const hasResult = !!result;
  useEffect(() => {
    if (!hasResult) return undefined;
    if (!window.history.state?.paccResult) window.history.pushState({ paccResult: 1 }, '');
    const onPop = (e) => { if (!e.state?.paccResult) { setResult(null); window.scrollTo({ top: 0 }); } };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [hasResult]);
  useEffect(() => { if (route.query.hw && HARDWARE_MAP[route.query.hw]) setHwId(route.query.hw); if (route.query.idea) setIdea(route.query.idea); }, [route.query.hw, route.query.idea]);
  const templates = useMemo(() => TEMPLATES[hwId] || [], [hwId]);

  const reqId = useRef(0);
  const generate = async () => {
    if (!idea.trim() || busy) return;
    const id = ++reqId.current;
    setBusy(true); setError(''); setResult(null);
    try {
      // 블록 설계가 도착하면 즉시 표시, 수업 흐름은 병렬로 받아 뒤에 채운다(먼저 도착하면 보관했다가 합침)
      let planBox;
      const r = await designProject({
        hardwareId: hwId, platformKey, idea: idea.trim(), extra,
        onLessonPlan: (plan) => { planBox = { plan }; if (reqId.current === id) setResult((cur) => (cur ? { ...cur, lessonPlan: plan || cur.lessonPlan, planPending: false, planFailed: plan === null } : cur)); },
      });
      if (reqId.current !== id) return;
      const plan = r.lessonPlan ?? planBox?.plan;
      setResult({ ...r, platformKey, hwId, idea: idea.trim(), lessonPlan: plan || null, planPending: plan === undefined && !planBox, planFailed: plan === null });
    } catch (e) { if (reqId.current === id) setError(e.message || String(e)); }
    finally { if (reqId.current === id) setBusy(false); }
  };

  const showSample = () => {
    const s = SAMPLES[hwId];
    const levels = {};
    for (const k of Object.keys(s.levels)) { const issues = []; levels[k] = { ...s.levels[k], blocks: normalizeTree(s.platformKey, s.levels[k].blocks, issues), issues }; }
    const c = checkLevels(s.platformKey, levels);
    setResult({ ...s, levels, hwId, sample: true, check: c });
    setPlatformKey(s.platformKey);
    setIdea(s.idea);
    setError('');
  };

  const onFeedback = async ({ levelKey, currentBlocks, userIdea }) => {
    setBusyFb(true);
    try { return await feedbackAndUpdate({ hardwareId: hwId, platformKey: result.platformKey, idea: result.idea || result.title, levelKey, currentBlocks, userIdea }); }
    catch (e) { setToast(e.message || String(e)); return null; }
    finally { setBusyFb(false); }
  };
  const onRegenerateLevel = async (levelKey) => {
    if (!result || result.sample) return;
    setBusyLevel(levelKey); setToast('');
    try {
      const { level, check } = await regenerateLevel({ hardwareId: hwId, platformKey: result.platformKey, idea: result.idea || result.title, extra, levelKey, result });
      setResult((r) => ({ ...r, levels: { ...r.levels, [levelKey]: level }, check }));
    } catch (e) { setToast(e.message || String(e)); }
    finally { setBusyLevel(null); }
  };
  const applyFeedback = (levelKey, blocks) => setResult((r) => ({ ...r, levels: { ...r.levels, [levelKey]: { ...r.levels[levelKey], blocks, issues: [] } } }));

  const swapVariant = async () => {
    if (!result || busy || hw.variants.length < 2) return;
    const other = hw.variants.find((v) => v.key !== result.platformKey);
    if (!other) return;
    if (result.sample) { setToast(`예시 설계는 ${hw.variants.find((v) => v.key === result.platformKey)?.label} 블록으로만 제공돼요. 아이디어를 입력해 설계하면 ${other.label} 블록으로도 바꿀 수 있어요.`); return; }
    setPlatformKey(other.key);
    const id = ++reqId.current;
    const prev = result;
    setBusy(true); setError('');
    try {
      let planBox;
      const r = await designProject({ hardwareId: hwId, platformKey: other.key, idea: prev.idea, extra, onLessonPlan: (plan) => { planBox = { plan }; if (reqId.current === id) setResult((cur) => (cur ? { ...cur, lessonPlan: plan || cur.lessonPlan, planPending: false, planFailed: plan === null } : cur)); } });
      if (reqId.current !== id) return;
      const plan = r.lessonPlan ?? planBox?.plan;
      setResult({ ...r, platformKey: other.key, hwId, idea: prev.idea, lessonPlan: plan || null, planPending: plan === undefined && !planBox, planFailed: plan === null });
    } catch (e) { if (reqId.current === id) { setPlatformKey(prev.platformKey); setToast(e.message || String(e)); } }
    finally { if (reqId.current === id) setBusy(false); }
  };

  const mode = aiMode();
  // 첫 화면에서 아이디어를 적고 넘어왔으면(go=1) 바로 설계를 시작한다 — 한 번만
  const autoRan = useRef(false);
  useEffect(() => { if (route.query.go === '1' && !autoRan.current && idea.trim() && idea === route.query.idea) { autoRan.current = true; try { window.history.replaceState(null, '', href('/connect', { hw: hwId, idea })); } catch { /* 무시 */ } generate(); } }, [idea, route.query.go]); // eslint-disable-line react-hooks/exhaustive-deps


  return (
    <div className="space-y-8">
      <h1 className="sr-only">코드 커넥트 — 아이디어를 실제 교구 블록으로 설계</h1>
      {/* 하드웨어 선택 */}
      <section className="flex gap-3 overflow-x-auto scrollbar-thin pb-1 no-print">
        {HARDWARE.map((h) => (
          <button key={h.id} onClick={() => setHwId(h.id)} className={`shrink-0 flex items-center gap-3 rounded-2xl px-4 py-3 border-2 transition text-left ${hwId === h.id ? 'border-slate-900 bg-slate-900 text-white shadow-lg' : 'border-slate-200 bg-white hover:border-slate-300'}`}>
            <KitTile hw={h} size={40} />
            <span><span className="block font-extrabold text-sm leading-tight">{h.name}</span><span className={`block text-[11px] font-bold ${hwId === h.id ? 'text-slate-300' : 'text-slate-500'}`}>{h.tool}</span></span>
          </button>
        ))}
      </section>

      {/* 입력 */}
      <section className="card p-6 md:p-8 relative overflow-hidden no-print">
        <div className="relative grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <label className="text-lg font-extrabold flex items-center gap-2"><Sparkles className="w-6 h-6 text-amber-400" /> {hw.short}로 어떤 로봇·인공지능을 만들고 싶나요?</label>
            <div className="flex flex-col md:flex-row gap-3">
              <input className="input text-lg flex-1" value={idea} onChange={(e) => setIdea(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing && e.keyCode !== 229) { e.preventDefault(); generate(); } }} enterKeyHint="go" aria-label="만들고 싶은 로봇·인공지능 아이디어" placeholder={`예: ${hw.ideas[0]}`} />
              <button onClick={generate} disabled={busy || !idea.trim()} className="btn btn-primary text-base shrink-0">{busy ? <><span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> 설계 중…</> : <><Bot className="w-5 h-5" /> 블록코딩 로직 뚝딱!</>}</button>
            </div>
            <div className="flex flex-wrap gap-2">
              {hw.ideas.map((s) => <button key={s} onClick={() => setIdea(s)} className="chip hover:bg-slate-200 transition cursor-pointer">{s}</button>)}
            </div>
            {templates.length > 0 && (
              <div className="rounded-2xl border border-violet-200 bg-violet-50/70 p-3">
                <div className="text-[11px] font-black text-slate-700 flex items-center gap-1 mb-2"><LayoutTemplate className="w-3.5 h-3.5" /> 연구회 추천 프로젝트 템플릿 — 교육청 피지컬 AI 설계 원리 반영</div>
                <div className="flex flex-wrap gap-2">
                  {templates.map((t) => <button key={t.id} onClick={() => setIdea(t.idea)} className="text-left rounded-xl bg-white border border-violet-200 hover:border-violet-400 px-3 py-2 transition"><div className="text-sm font-extrabold text-slate-800">{t.name}</div><div className="text-[11px] text-slate-500">{t.tags.join(' · ')}</div></button>)}
                </div>
              </div>
            )}
            <div className="flex flex-wrap gap-3 items-center pt-1">
              {hw.variants.length > 1 && (
                <div className="seg">{hw.variants.map((v) => <button key={v.key} className={platformKey === v.key ? 'on' : ''} onClick={() => setPlatformKey(v.key)}>{v.label}</button>)}</div>
              )}
              <button onClick={() => setShowAdv(!showAdv)} className="text-xs font-bold text-slate-500 underline">학급 조건 추가 {showAdv ? '▲' : '▼'}</button>
            </div>
            {showAdv && <input className="input text-sm" value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="예: 4학년, 2인 1조, 40분 2차시, 센서는 근접 센서만 사용, 변수 이름은 한글로" />}
          </div>
          <SpecCard hw={hw} compact collapsible />
        </div>
      </section>

      {/* 상태 */}
      {busy && (
        <div ref={busyRef} className="card p-7 md:p-10 no-print" role="status" aria-live="polite">
          <div className="flex items-center gap-4 max-w-xl mx-auto">
            <span className="load-blocks shrink-0" style={{ '--kit': hw.color }} aria-hidden="true"><i /><i /><i /></span>
            <div><p className="text-lg md:text-xl font-extrabold leading-snug">인공지능 쌤이 {hw.short} 블록을 조립하고 있어요!</p><p className="text-sm text-slate-500 mt-0.5">보통 10초 안팎 걸려요.</p></div>
          </div>
          <ol className="mt-6 max-w-xl mx-auto space-y-2">
            {LOADING_MSGS.map((m, i) => {
              const done = i < msgIdx; const now = i === msgIdx;
              return (
                <li key={m} className={`flex items-center gap-3 rounded-2xl px-4 py-2.5 text-sm font-bold transition ${now ? 'bg-lime-50 text-slate-900 ring-2 ring-lime-300' : done ? 'text-slate-600' : 'text-slate-400'}`}>
                  <span className={`w-6 h-6 rounded-full grid place-items-center text-[11px] font-black shrink-0 ${done ? 'bg-lime-500 text-white' : now ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-500'}`}>{done ? <Check className="w-3.5 h-3.5" /> : now ? <span className="w-3 h-3 border-2 border-white/40 border-t-white rounded-full animate-spin" /> : i + 1}</span>
                  {m}{now ? '…' : ''}
                </li>
              );
            })}
          </ol>
        </div>
      )}
      {error && !busy && (
        <div className="card p-6 border-rose-200 bg-rose-50 text-rose-800 flex gap-3 items-start">
          <AlertTriangle className="w-6 h-6 shrink-0" />
          <div className="text-sm space-y-2">
            <p className="font-extrabold">AI 설계 중 문제가 생겼어요.</p>
            <p className="break-all">{error}</p>
            <p className="text-rose-700">잠시 후 다시 시도해 주세요. (연결 모드: {mode.label})</p>
            <div className="flex flex-wrap gap-2 pt-1"><button className="btn btn-dark !py-2 !px-3.5 text-sm" onClick={generate}>다시 시도</button><button className="btn btn-ghost !py-2 !px-3.5 text-sm" onClick={showSample}>{hw.short} 예시 설계로 보기</button></div>
          </div>
        </div>
      )}
      {!result && !busy && !error && (
        <div className="text-center text-sm text-slate-500 no-print">
          아이디어를 입력해 설계를 시작하거나, <button onClick={showSample} className="inline-flex items-center gap-1 font-bold text-slate-800 underline"><Eye className="w-4 h-4" /> {hw.short} 예시 설계 미리보기</button>
        </div>
      )}

      {result && !busy && (
        <div ref={resultRef} className="scroll-mt-20">
        <ResultView
          hardware={HARDWARE_MAP[result.hwId]} platformKey={result.platformKey} result={result}
          onFeedback={result.sample ? undefined : onFeedback} onApplyFeedback={applyFeedback} busyFeedback={busyFb}
          onRegenerateLevel={onRegenerateLevel} busyLevel={busyLevel}
          variantOptions={HARDWARE_MAP[result.hwId].variants} onSwapVariant={swapVariant}
        />
        </div>
      )}
      {toast && (
        <div role="status" aria-live="polite" className="fixed z-50 left-1/2 -translate-x-1/2 bottom-24 lg:bottom-5 w-[min(92vw,560px)] rounded-2xl bg-[#0b1220] text-white shadow-2xl px-4 py-3 flex gap-3 items-start pop no-print">
          <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
          <p className="text-sm leading-relaxed flex-1">{toast}</p>
          <button onClick={() => setToast('')} aria-label="알림 닫기" className="text-slate-300 hover:text-white"><X className="w-5 h-5" /></button>
        </div>
      )}
      {result?.sample && <p className="text-xs text-center text-slate-500 no-print">※ 예시 설계는 AI 호출 없이 내장된 데이터로 표시됩니다. 아이디어를 입력해 설계하면 피드백 기능도 사용할 수 있어요.</p>}
    </div>
  );
}
