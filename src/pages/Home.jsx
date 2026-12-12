import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Play, Plug, ShieldCheck, Blocks, Wand2, Sparkles, Route, Users, ClipboardCheck, Compass, Cpu } from 'lucide-react';
import { HARDWARE, HARDWARE_MAP } from '../data/hardware.js';
import { SAMPLES } from '../data/samples.js';
import { PLATFORMS, countBlocks, getBlockDef } from '../blocks/engine.js';
import BlockCanvas from '../components/BlockCanvas.jsx';
import KitIcon, { KitTile } from '../components/KitIcon.jsx';
import FollowPlayer, { CatLegend } from '../components/FollowPlayer.jsx';
import { LEVELS } from '../data/hardware.js';
import { href } from '../lib/router.js';
import { STAGES, ALGORITHM_PATTERN, ROLES } from '../lib/knowledge.js';

/** 조립도 안의 인공지능 꾸러미 블록 수 (조건 칸에 끼운 블록까지) */
function countAI(platformKey, list) {
  let k = 0;
  for (const b of list || []) {
    if (getBlockDef(platformKey, b.type)?.cat === 'ai') k += 1;
    for (const v of Object.values(b.params || {})) if (v && typeof v === 'object') k += countAI(platformKey, [v]);
    k += countAI(platformKey, b.children) + countAI(platformKey, b.elseChildren);
  }
  return k;
}
/** 첫 화면에 보여 줄 단계 — 인공지능 블록이 든 단계가 있으면 그것(심화), 없으면 기초 */
function demoLevel(sample) {
  for (const key of ['advanced', 'standard']) { const blocks = sample.levels[key]?.blocks; if (blocks && countAI(sample.platformKey, blocks) > 0) return { key, blocks, ai: countAI(sample.platformKey, blocks) }; }
  return { key: 'basic', blocks: sample.levels.basic.blocks, ai: 0 };
}

const reducedMotion = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return true; } };

/**
 * 여는 장면 — 이 앱이 하는 일 그대로: 학생의 말 한 줄이 적히고, 그 교구에 실제로 있는 블록이 하나씩 끼워진다.
 * 블록은 그림이 아니라 진짜 조립도(예시 설계)를 앱의 블록 렌더러로 그린 것이다.
 * 사이트 이름이 '피지컬 AI' 이므로, 인공지능 블록이 든 단계(심화)를 보여 주고 그 블록을 돋보이게 한다.
 * 한 교구가 끝나면 다음 교구로 넘어간다. 교구를 직접 고르면 그 교구에서 멈춘다. 움직임을 줄인 기기에서는 완성된 모습만.
 */
/** 교구마다: 무엇을 알아차리고(인공지능·센서) → 교구가 무엇을 하는지 */
const ACT = {
  hamster: { sense: 'hand', seen: '편 손 인식', does: '멈추고 빨간 불' },
  tory: { sense: 'hand', seen: '편 손 인식', does: '이륙해서 떠 있기' },
  spike: { sense: 'object', seen: '분류 완료', does: '수거함으로 옮기기' },
  microbit: { sense: 'shake', seen: '흔들림 감지', does: '걸음 수 올리기' },
};

/** 인공지능·센서가 알아차리는 장면 — 직접 그린 그림 */
function SenseArt({ kind }) {
  if (kind === 'hand') {
    return (
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 34V17a3 3 0 016 0v13M28 28V12a3 3 0 016 0v16M34 29V15a3 3 0 016 0v17M40 33v-9a3 3 0 016 0v15c0 9-6 15-14 15s-12-4-16-12l-3-6a3 3 0 015-3l4 5" />
        </g>
      </svg>
    );
  }
  if (kind === 'object') {
    return (
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"><path d="M25 10h14v7l4 7v26a4 4 0 01-4 4H25a4 4 0 01-4-4V24l4-7z" /><path d="M21 31h22M21 43h22" /></g>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"><rect x="22" y="20" width="20" height="24" rx="5" /><path d="M12 24c-3 5-3 11 0 16M52 24c3 5 3 11 0 16M6 20c-4 8-4 16 0 24M58 20c4 8 4 16 0 24" /></g>
    </svg>
  );
}

/** 블록이 다 붙으면: 알아차림 → 신호 → 교구가 움직인다 ('피지컬 AI' 한 장면) */
function PhysicalStrip({ hw, on }) {
  const act = ACT[hw.id] || ACT.hamster;
  return (
    <div className={`phys ${on ? 'on' : ''} phys-${hw.id}`} style={{ '--kit': hw.color }} aria-hidden="true">
      <div className="phys-sense"><span className="phys-frame"><SenseArt kind={act.sense} /><i /></span><em>{act.seen}</em></div>
      <div className="phys-wire"><i /><i /><i /></div>
      <div className="phys-kit"><span className="phys-body"><KitIcon id={hw.id} size={58} color={hw.color} live={on} className="text-white" /></span><em>{act.does}</em></div>
    </div>
  );
}

function LiveDemo({ hwId, auto, onDone, onFollow }) {
  const hw = HARDWARE_MAP[hwId]; const sample = SAMPLES[hwId];
  const { blocks, ai, key: lvKey } = demoLevel(sample); const n = countBlocks(blocks); const wait = Math.min(n, 9);
  const still = useRef(reducedMotion()).current;
  const [typed, setTyped] = useState(still ? sample.idea.length : 0);
  const [phase, setPhase] = useState(still ? 'done' : 'type'); // type → build → done
  useEffect(() => {
    if (still) { setTyped(sample.idea.length); setPhase('done'); return undefined; }
    setTyped(0); setPhase('type');
    let i = 0; const timers = [];
    const t = setInterval(() => {
      i += 1; setTyped(i);
      if (i >= sample.idea.length) {
        clearInterval(t);
        timers.push(setTimeout(() => setPhase('build'), 420));
        timers.push(setTimeout(() => setPhase('done'), 420 + 260 + wait * 170 + 300));
        if (auto) timers.push(setTimeout(() => onDone?.(), 420 + 260 + wait * 170 + 7600));
      }
    }, 62);
    return () => { clearInterval(t); timers.forEach(clearTimeout); };
  }, [hwId, auto]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="demo" style={{ '--kit': hw.color }} aria-label={`예시: “${sample.idea}” → ${hw.name} ${PLATFORMS[sample.platformKey]?.tool || hw.tool} 블록 ${n}개`} role="img">
      <div className="demo-say">
        <span className="demo-who">학생</span>
        <p className="demo-line">“{sample.idea.slice(0, typed)}{phase === 'type' && <i className="demo-caret" />}{typed >= sample.idea.length ? '”' : ''}</p>
      </div>
      <div className={`demo-wire ${phase !== 'type' ? 'on' : ''}`} aria-hidden="true"><i /></div>
      <div className="demo-stage">
        <div className="demo-kit"><KitTile hw={hw} size={38} /><span><b>{hw.name}</b><em>{hw.tool} 블록{lvKey === 'advanced' ? ' · 심화' : ''}</em></span>{ai > 0 && <span className={`demo-ai ${phase !== 'type' ? 'on' : ''}`}><Sparkles className="w-3.5 h-3.5" /> 인공지능 블록 {ai}개</span>}</div>
        <CatLegend platformKey={sample.platformKey} blocks={blocks} className={`dark ${phase !== 'type' ? 'on' : ''}`} />
        {phase === 'type'
          ? <div className="demo-wait" aria-hidden="true">{[0, 1, 2, 3].map((k) => <i key={k} style={{ width: `${46 + ((k * 37) % 40)}%` }} />)}</div>
          : <div className={`demo-canvas ${phase === 'done' ? 'run' : ''}`} key={hwId}><BlockCanvas platformKey={sample.platformKey} blocks={blocks} compact showCategory animate={false} /><i className="demo-scan" /></div>}
        <PhysicalStrip hw={hw} on={phase === 'done'} />
        <p className={`demo-ok ${phase === 'done' ? 'on' : ''}`}><Check className="w-4 h-4" strokeWidth={3} /> {hw.tool}에 실제로 있는 블록 {n}개{ai > 0 ? ` · 인공지능 블록 ${ai}개 포함` : ' · 코드는 블록에서 자동 변환'}</p>
      </div>
      <button type="button" className="demo-follow" onClick={() => onFollow?.({ sample, blocks, lvKey })}><Play className="w-4 h-4" /> 이 예시, 한 블록씩 따라 조립해 보기</button>
    </div>
  );
}

export default function Home() {
  const [hwId, setHwId] = useState('hamster');
  const [auto, setAuto] = useState(true);
  const [idea, setIdea] = useState('');
  const [follow, setFollow] = useState(null); // 첫 화면에서 바로 여는 따라 조립 (예시 설계 — AI 호출 없음)
  const hw = HARDWARE_MAP[hwId];
  // 아래 구역은 화면에 들어올 때 차례로 올라온다
  useEffect(() => {
    const els = [...document.querySelectorAll('.rise')];
    if (!('IntersectionObserver' in window)) { els.forEach((el) => el.classList.add('in')); return undefined; }
    const io = new IntersectionObserver((list) => list.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
  const next = () => setHwId((cur) => HARDWARE[(HARDWARE.findIndex((h) => h.id === cur) + 1) % HARDWARE.length].id);
  const go = (e) => { e.preventDefault(); window.location.hash = href('/connect', { hw: hwId, idea: idea.trim(), go: idea.trim() ? 1 : '' }).slice(1); };
  return (
    <div className="space-y-24 pb-10">
      {/* HERO — 말 한 줄 → 진짜 블록 */}
      <section className="hero rounded-[28px] sm:rounded-[36px] -mt-4 px-5 sm:px-8 md:px-14 pt-12 pb-12 md:pt-16 md:pb-16">
        <div className="relative grid grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_minmax(0,.92fr)] gap-10 lg:gap-12 items-center">
          <div className="fade-up min-w-0">
            <p className="text-[12.5px] font-bold text-slate-400 [word-break:keep-all]">서울특별시교육청 AI피지컬컴퓨팅융합교육연구회 · 학교자율시간 프로그램</p>
            <h1 className="hero-h mt-4 text-[2rem] sm:text-[3.2rem] xl:text-[3.5rem] font-black leading-[1.1] tracking-tight"><span className="hl"><span>학생의 말 한 줄이</span></span><span className="hl"><span className="whitespace-nowrap" style={{ animationDelay: '.14s' }}><span className="text-lime-300">진짜 교구 블록</span>이 됩니다</span></span></h1>
            <p className="mt-5 text-slate-300 text-base sm:text-lg leading-relaxed max-w-xl [word-break:keep-all]">피지컬 AI 코드 커넥트는 교구에 실제로 있는 블록과 인공지능 블록만으로 기초·기본·심화 조립도를 만들고, 코드와 4단계 수업 흐름까지 함께 설계합니다.</p>
            <form onSubmit={go} className="hero-form mt-8">
              <div className="hero-kits" role="radiogroup" aria-label="교구 고르기">
                {HARDWARE.map((h) => (
                  <button key={h.id} type="button" role="radio" aria-checked={hwId === h.id} onClick={() => { setHwId(h.id); setAuto(false); }} className={hwId === h.id ? 'on' : ''} style={{ '--kit': h.color }}>
                    <KitIcon id={h.id} size={20} color={h.color} /> {h.short}
                  </button>
                ))}
              </div>
              <div className="hero-ask">
                <input value={idea} onChange={(e) => setIdea(e.target.value)} onFocus={() => setAuto(false)} placeholder={`예: ${hw.ideas?.[0] || SAMPLES[hwId].idea}`} aria-label="학생의 아이디어 한 줄" />
                <button type="submit" className="btn btn-primary"><Cpu className="w-5 h-5" /> 블록으로 만들기</button>
              </div>
            </form>
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] font-bold text-slate-400">
              <span><b className="stat text-white">{import.meta.env.VITE_BLOCK_COUNT || '369'}</b> 검증된 실제 블록</span>
              <span><b className="text-white">3</b> 단계 기초·기본·심화</span>
              <a href={href('/tutorial')} className="inline-flex items-center gap-1.5 text-lime-300 hover:text-lime-200"><Plug className="w-4 h-4" /> 교구 연결부터 하기</a>
            </div>
          </div>
          <div className="fade-up min-w-0" style={{ animationDelay: '.12s' }}><LiveDemo hwId={hwId} auto={auto && !follow} onDone={next} onFollow={(f) => { setAuto(false); setFollow(f); }} /></div>
        </div>
      </section>

      {follow && (
        <FollowPlayer platformKey={follow.sample.platformKey} blocks={follow.blocks} title={follow.sample.title} levelName={LEVELS.find((x) => x.key === follow.lvKey)?.name || ''}
          goal={follow.sample.levels[follow.lvKey]?.goal} concepts={follow.sample.levels[follow.lvKey]?.ctConcepts} tryThis={follow.sample.levels[follow.lvKey]?.tryThis} hardware={hw} onClose={() => setFollow(null)} />
      )}

      {/* 하드웨어 */}
      <section>
        <div className="max-w-2xl"><h2 className="text-3xl md:text-5xl font-black tracking-tight mt-2">어떤 교구로 수업하나요?</h2><p className="text-slate-500 mt-3 text-lg">교구를 고르면 그 교구에 실제로 있는 블록·센서·출력만 사용해 설계합니다. 없는 기능은 창의적으로 우회합니다.</p></div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6 mt-10">
          {HARDWARE.map((h, i) => (
            <a key={h.id} href={href('/connect', { hw: h.id })} className="hw-card tilt rise block group" style={{ '--i': i }}>
              <div className="hw-top flex items-end justify-between p-5" style={{ '--kit': h.color }}>
                <KitIcon id={h.id} size={76} color={h.color} className="hw-art text-white" />
                <span className="chip bg-white/10 border-white/15 text-white relative z-10">{h.tool}</span>
              </div>
              <div className="p-6">
                <h3 className="font-black text-xl">{h.name}</h3>
                <p className="text-xs font-bold text-slate-500 mt-0.5">{h.vendor}</p>
                <p className="text-sm text-slate-600 mt-3 leading-relaxed min-h-[4.5rem]">{h.tagline}</p>
                <div className="mt-5 flex items-center gap-1.5 text-sm font-extrabold text-[#4d7c0f] group-hover:gap-2.5 transition-all">이 교구로 코드 커넥트 <ArrowRight className="w-4 h-4" /></div>
              </div>
            </a>
          ))}
        </div>
      </section>

      {/* 어떻게 다른가 */}
      <section className="grid lg:grid-cols-3 gap-6">
        {[
          { icon: Blocks, title: '블록 이름 1:1 일치', body: '엔트리(entryjs 소스), 메이크코드 한국어 UI, 스파이크 앱 표기를 카탈로그로 고정. AI는 카탈로그 안에서만 조립하고, 없는 블록은 자동 차단·수정 요청됩니다.', color: '#4562f5' },
          { icon: ShieldCheck, title: '코드는 블록에서 자동 생성', body: 'AI가 코드를 “쓰지” 않습니다. 조립도에서 엔트리 파이썬 · roboid · MakeCode JS/Python · SPIKE Python을 결정적으로 변환해 존재하지 않는 명령이 끼어들 수 없습니다.', color: '#00b6b1' },
          { icon: Wand2, title: '하드웨어 한계 돌파', body: '“하늘을 나는 햄스터”처럼 교구 한계를 넘는 상상도 거부하지 않고, 실제 센서·출력으로 표현하는 대안을 제시해 학생의 동기를 지켜줍니다.', color: '#f59e0b' },
        ].map((f, i) => { const I = f.icon; return (
          <div key={f.title} className="card p-8 tilt rise" style={{ '--i': i }}><div className="w-12 h-12 rounded-2xl grid place-items-center bg-[#0b1220] text-lime-300"><I className="w-6 h-6" /></div><h3 className="font-black text-xl mt-5">{f.title}</h3><p className="text-[15px] text-slate-600 leading-relaxed mt-2">{f.body}</p></div>
        ); })}
      </section>

      {/* 설계 원리 */}
      <section className="rounded-[36px] bg-[#0b1220] text-white p-8 md:p-14 relative overflow-hidden">
        <div className="relative grid lg:grid-cols-[1fr_1.2fr] gap-12">
          <div>
            <h2 className="text-3xl md:text-5xl font-black tracking-tight mt-2">코드만 뽑는 게 아니라,<br />수업 흐름까지 설계합니다.</h2>
            <p className="text-slate-300 mt-5 text-lg leading-relaxed">서울특별시교육청 피지컬 AI 교육자료의 교수학습 설계 구조(4단계 흐름 · 센서→AI→판단→출력 알고리즘 패턴 · 모둠 역할 · 평가 관점)를 내부 지식으로 심어, 모든 설계 결과에 <b className="text-white">학교자율시간 차시 계획·평가·안전 지도</b>를 함께 제공합니다.</p>
            <div className="mt-6 flex flex-wrap gap-2">{ROLES.map((r) => <span key={r} className="chip glass-dark text-white border-white/15"><Users className="w-3.5 h-3.5" /> {r}</span>)}</div>
            <a href={href('/guide')} className="mt-8 inline-flex items-center gap-1.5 text-sm font-extrabold text-lime-300 hover:text-lime-200 hover:gap-2.5 transition-all"><Compass className="w-4 h-4" /> 설계 원리 자세히 보기 <ArrowRight className="w-4 h-4" /></a>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            {STAGES.map((s, i) => (
              <div key={s.key} className="glass-dark rounded-3xl p-5 rise" style={{ animationDelay: `${i * 100}ms` }}>
                <div className="flex items-center gap-3"><span className="step-num">{i + 1}</span><div><div className="font-black">{s.name}</div><div className="text-[11px] text-lime-300 font-bold">{s.en}</div></div></div>
                <p className="text-sm text-slate-300 mt-3 leading-relaxed">{s.desc}</p>
              </div>
            ))}
            <div className="sm:col-span-2 glass-dark rounded-3xl p-5 flex flex-wrap items-center gap-2 text-sm font-bold">
              <Route className="w-5 h-5 text-lime-300" /> {ALGORITHM_PATTERN.map((a, i) => <React.Fragment key={a}><span className="text-white">{a}</span>{i < ALGORITHM_PATTERN.length - 1 && <ArrowRight className="w-4 h-4 text-slate-500" />}</React.Fragment>)}
            </div>
          </div>
        </div>
      </section>

      {/* 흐름 */}
      <section>
        <div className="max-w-2xl"><h2 className="text-3xl md:text-5xl font-black tracking-tight mt-2">수업은 이렇게 흘러가요</h2></div>
        <div className="grid md:grid-cols-4 gap-5 mt-10">
          {[[Plug, '교구 연결 튜토리얼', '게임처럼 체크포인트를 넘으며 5분 안에 연결. 현장 문제 해결법 포함.'], [Sparkles, '아이디어 → 블록 조립도', '학생 말 한 줄이 기초·기본·심화 3단계 실제 블록 조립도로.'], [Cpu, '따라 조립 & 텍스트 코드', '큰 화면에 띄워 한 블록씩 같이 붙이고, 블록에서 자동 변환된 코드까지. 인쇄해 활동지로.'], [ClipboardCheck, '수업 흐름 · 평가 · 피드백', '4단계 차시 계획과 평가 관점, 아이디어를 더하면 블록이 즉시 업데이트.']].map(([I, t, d], i) => (
            <div key={t} className="card p-7 rise" style={{ '--i': i }}><div className="flex items-center gap-3"><span className="step-num">{i + 1}</span><I className="w-5 h-5 text-slate-500" /></div><h3 className="font-black text-lg mt-4">{t}</h3><p className="text-sm text-slate-600 mt-2 leading-relaxed">{d}</p></div>
          ))}
        </div>
      </section>
    </div>
  );
}
