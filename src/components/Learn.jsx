import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Camera, Check, ChevronLeft, HelpCircle, Lightbulb, Play, RotateCcw, Users, Wrench } from 'lucide-react';
import BlockCanvas from './BlockCanvas.jsx';
import { CtTile } from './CtElements.jsx';
import Sim, { canSim } from './Sim.jsx';
import { PLATFORMS } from '../blocks/engine.js';
import { thColor, thOf } from '../lib/thinking.js';
import { aiFallback, blankQuizzes, bugQuiz, fixCards, markTree, orderQuiz, predictQuiz, splitForSheet, tagTree } from '../lib/learn.js';

/**
 * 스스로 배우기 — 블록을 다 붙인 다음의 길.
 *   ① 돌려 보기 전에 예측한다 → ② 교구에서 실행해 조립도와 견준다 → (다르면) ③ 스스로 고치기 카드
 *   → ④ 오늘 내가 해낸 것 → 더 하고 싶으면 도전(빈칸 · 틀린 블록 찾기 · 순서 맞추기) → 제출용 한 장.
 * 원칙: 어느 화면에서도 멈춰 서지 않는다. 모든 과제는 그 자리에서 맞고 틀림을 알려 주고,
 *       도움은 세 단계(방향 → 좁히기 → 답과 까닭)로 열리며, 답을 보고도 다음으로 갈 수 있다.
 * 과제는 미리 써 둔 것이 아니라 이 조립도에서 뽑는다 (lib/learn.js) — 아이마다 아이디어가 달라도 된다.
 */

const calm = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return true; } };

/** 세 단계 도움 — 누를 때마다 한 단계씩 열린다 */
function Hints({ list, level, onMore }) {
  const names = ['방향 알려 주기', '범위 좁히기', '답 보기'];
  return (
    <div className="ln-hints">
      {list.slice(0, level).map((h, i) => <p key={i} className="ln-hint" style={{ '--i': i }}><Lightbulb className="w-4 h-4" aria-hidden="true" /><span><b>{names[i]}</b>{h}</span></p>)}
      {level < list.length && <button type="button" className="ln-hint-btn" onClick={onMore}><HelpCircle className="w-4 h-4" /> 막혔어요 · {names[level]} <em>{level + 1}/{list.length}</em></button>}
    </div>
  );
}

/** 안의 것이 칸보다 넓으면 줄여서 한눈에 들어오게 한다 */
function Fit({ className = '', children }) {
  const box = useRef(null); const inner = useRef(null); const [zoom, setZoom] = useState(1);
  useLayoutEffect(() => {
    const fit = () => { const b = box.current; const c = inner.current; if (!b || !c) return; const cs = getComputedStyle(b); const room = b.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); setZoom((z) => { const w = c.scrollWidth / z; return Math.min(1, room / w); }); };
    fit(); window.addEventListener('resize', fit); return () => window.removeEventListener('resize', fit);
  }, []);
  // 많이 줄여야 하면 글이 안 읽히므로 아예 숨긴다 (자리만 차지하고 보이지 않게 — 폭을 다시 잴 수 있도록)
  return <div ref={box} className={`${className} ${zoom < 0.8 ? 'is-off' : ''}`}><div ref={inner} style={{ zoom: Math.max(zoom, 0.8), width: 'max-content' }}>{children}</div></div>;
}

/** 길잡이 줄 — 지금 어디쯤인지. 도전 중에는 언제든 그만둘 수 있다. */
function Rail({ steps, at, quiz, onQuit }) {
  if (quiz) return (
    <div className="ln-rail quiz"><span className="ln-rail-q">골라서 도전<b>{quiz}</b></span><button type="button" onClick={onQuit}>그만하고 돌아가기</button></div>
  );
  return (
    <ol className="ln-rail" aria-label="지금 하는 일">
      {steps.map((x, i) => <li key={x.k} className={i < at ? 'done' : i === at ? 'now' : ''} aria-current={i === at ? 'step' : undefined}><span>{i < at ? <Check className="w-3.5 h-3.5" strokeWidth={3.5} /> : i + 1}</span>{x.t}</li>)}
    </ol>
  );
}

/** 밝은 작업 공간 — 빈칸이나 켜진 블록이 있으면 그 자리가 보이게 옮긴다 */
function Stage({ children, className = '', watch = null }) {
  const ref = useRef(null);
  useEffect(() => { const box = ref.current; const el = box?.querySelector('.bk-m-good, .bk-hole') || box?.querySelector('.bk-m-ask'); if (!el) return; const a = el.getBoundingClientRect(); const b = box.getBoundingClientRect(); box.scrollTo({ top: box.scrollTop + a.top - b.top - (b.height - a.height) / 2, left: box.scrollLeft + Math.min(0, a.left - b.left - 24) + Math.max(0, a.right - b.right + 24), behavior: calm() ? 'auto' : 'smooth' }); }, [watch]); // 바깥 화면은 움직이지 않고 이 칸 안에서만 옮긴다
  return <div ref={ref} className={`ln-stage ${className}`}>{children}</div>;
}

// ---------- 빈칸 ----------
function Blank({ platformKey, list, onDone }) {
  const [i, setI] = useState(0); const [lv, setLv] = useState(0); const [out, setOut] = useState([]); const [ok, setOk] = useState(false);
  const [score, setScore] = useState({ right: 0, hints: 0 });
  const [shake, setShake] = useState(-1);
  const q = list[i];
  const hidden = lv >= 2 ? q.choices.findIndex((c, idx) => !c.ok && !out.includes(idx)) : -1;
  const solved = ok || lv >= 3;
  const pick = (c, idx) => { if (solved) return; if (c.ok) { setOk(true); setScore((s) => ({ ...s, right: s.right + (out.length === 0 && lv === 0 ? 1 : 0) })); } else { setShake(idx); setOut((o) => [...o, idx]); } };
  const go = () => { const s = { ...score, hints: score.hints + lv }; if (i + 1 >= list.length) { onDone({ total: list.length, right: s.right, hints: s.hints }); return; } setScore(s); setI(i + 1); setLv(0); setOut([]); setOk(false); setShake(-1); };
  return (
    <div className="ln-quiz" key={i}>
      <div className="ln-ask">
        <p className="fp-kicker">{i + 1} / {list.length}<span className="ln-dots">{list.map((_, k) => <i key={k} className={k < i ? 'done' : k === i ? 'now' : ''} />)}</span></p>
        <h3>빈칸에 들어갈 블록을 골라요</h3>
        <ul className="ln-choices">
          {q.choices.map((c, idx) => (
            <li key={idx}><button type="button" disabled={solved || out.includes(idx) || idx === hidden} className={`${solved && c.ok ? 'ok' : ''} ${out.includes(idx) ? 'no' : ''} ${shake === idx && !solved ? 'shake' : ''} ${idx === hidden ? 'gone' : ''}`} onClick={() => pick(c, idx)}>
              <BlockCanvas platformKey={platformKey} blocks={[c.node]} compact showCategory={false} animate={false} />
            </button></li>
          ))}
        </ul>
        {out.length > 0 && !solved && <p className="ln-say no">그 블록은 다른 자리에 어울려요. 빈칸의 위아래 블록을 다시 읽어 봐요.</p>}
        {solved
          ? <><p className="ln-say ok"><Check className="w-5 h-5" strokeWidth={3} /><span><b>{ok ? '맞아요!' : '답은 이 블록이에요.'}</b> {q.why}</span></p><button type="button" className="ln-go" onClick={go}>{i + 1 >= list.length ? '다 했어요' : '다음 빈칸'} <ArrowRight className="w-4 h-4" /></button></>
          : <Hints list={[q.hint1, '보기 하나를 지웠어요. 남은 둘 가운데에서 골라 봐요.', `「${q.answer}」`]} level={lv} onMore={() => setLv(lv + 1)} />}
      </div>
      <Stage watch={`${i}${solved}`}><BlockCanvas platformKey={platformKey} blocks={solved ? q.full : q.tree} showCategory={false} animate={false} /></Stage>
    </div>
  );
}

// ---------- 틀린 블록 찾기 ----------
function Bug({ platformKey, q, goal, onDone }) {
  const [lv, setLv] = useState(0); const [miss, setMiss] = useState([]); const [ok, setOk] = useState(false);
  const solved = ok || lv >= 3;
  const tree = useMemo(() => {
    if (solved) return q.fixed;
    const marks = {}; miss.forEach((id) => { marks[id] = 'no'; });
    if (lv >= 2) q.narrow.forEach((id) => { if (!marks[id]) marks[id] = 'cand'; });
    return markTree(q.tree, marks);
  }, [q, miss, lv, solved]);
  const pick = (node) => { if (solved) return; if (node._id === q.id || node._id === q.near) setOk(true); else setMiss((m) => (m.includes(node._id) ? m : [...m, node._id])); };
  return (
    <div className="ln-quiz">
      <div className="ln-ask">
        <h3>한 군데가 바뀌었어요. 그 블록을 눌러요</h3>
        {goal && <p className="ln-goal"><b>만들려던 것</b>{goal}</p>}
        <p className="ln-sub">내가 조립한 화면과 견주어 봐도 좋아요. 다른 곳을 찾는 것이 고치기의 첫걸음이에요.</p>
        {miss.length > 0 && !solved && <p className="ln-say no">그 블록은 원래와 같아요. ({miss.length}번 눌렀어요)</p>}
        {solved
          ? <><p className="ln-say ok"><Check className="w-5 h-5" strokeWidth={3} /><span><b>{ok ? '찾았어요!' : '여기였어요.'}</b> 「{q.wrong}」가 아니라 「{q.right}」여야 해요.</span></p><button type="button" className="ln-go" onClick={() => onDone({ total: 1, right: ok && lv === 0 && miss.length === 0 ? 1 : 0, hints: lv })}>다 했어요 <ArrowRight className="w-4 h-4" /></button></>
          : <Hints list={[`「${q.cat}」 꾸러미의 블록이에요. 그 색의 블록만 살펴봐요.`, '테두리가 켜진 블록 셋 가운데 하나예요.', `「${q.wrong}」`]} level={lv} onMore={() => setLv(lv + 1)} />}
      </div>
      <Stage watch={solved}><BlockCanvas platformKey={platformKey} blocks={tree} showCategory={false} animate={false} onPick={solved ? null : pick} /></Stage>
    </div>
  );
}

// ---------- 순서 맞추기 ----------
function Order({ platformKey, q, onDone }) {
  const [done, setDone] = useState([]); const [lv, setLv] = useState(0); const [bad, setBad] = useState(0); const [wrong, setWrong] = useState(0);
  const shown = lv >= 3 ? q.order : lv >= 2 && done.length === 0 ? [q.order[0]] : done;
  const solved = shown.length >= q.order.length;
  const byId = useMemo(() => Object.fromEntries(q.cards.map((c) => [c._id, c])), [q]);
  const pick = (c) => { if (solved) return; if (c._id === q.order[shown.length]) { setDone([...shown, c._id]); setBad(0); } else { setBad(c._id); setWrong((w) => w + 1); } };
  return (
    <div className="ln-quiz">
      <div className="ln-ask">
        <h3>먼저 실행될 블록부터 차례로 눌러요</h3>
        {q.into && <p className="ln-sub">「{q.into}」 안에 들어가는 블록들이에요.</p>}
        <ul className="ln-choices">
          {q.cards.map((c) => (
            <li key={c._id}><button type="button" disabled={shown.includes(c._id)} className={`${shown.includes(c._id) ? 'used' : ''} ${bad === c._id ? 'no shake' : ''}`} onClick={() => pick(c)}>
              <BlockCanvas platformKey={platformKey} blocks={[c]} compact showCategory={false} animate={false} />
            </button></li>
          ))}
        </ul>
        {bad > 0 && !solved && <p className="ln-say no">아직 그 블록의 차례가 아니에요.</p>}
        {solved
          ? <><p className="ln-say ok"><Check className="w-5 h-5" strokeWidth={3} /><span><b>{lv >= 3 ? '조립도의 순서예요.' : '차례가 맞아요!'}</b> 순서를 바꿔도 결과가 같은 블록도 있어요. 두 블록을 바꾸면 무엇이 달라질지 직접 해 봐요.</span></p><button type="button" className="ln-go" onClick={() => onDone({ total: 1, right: lv === 0 && wrong === 0 ? 1 : 0, hints: lv })}>다 했어요 <ArrowRight className="w-4 h-4" /></button></>
          : <Hints list={[`첫 블록은 「${q.firstCat}」 꾸러미의 블록이에요.`, '첫 블록을 놓아 드렸어요. 그다음부터 이어 가요.', q.names.join(' → ')]} level={lv} onMore={() => setLv(lv + 1)} />}
      </div>
      <Stage className="ln-order">
        <p className="ln-order-h">내가 놓은 차례</p>
        <ol>
          {q.order.map((id, k) => <li key={id} className={k < shown.length ? 'on' : ''}><span>{k + 1}</span>{k < shown.length ? <BlockCanvas platformKey={platformKey} blocks={[byId[shown[k]]]} compact showCategory={false} animate={false} /> : <i />}</li>)}
        </ol>
      </Stage>
    </div>
  );
}

// ---------- 제출용 한 장 ----------
function Sheet({ platformKey, blocks, title, levelName, hardware, goal, thinks, log, onBack }) {
  const box = useRef(null); const inner = useRef(null); const [zoom, setZoom] = useState(1);
  const [who, setWho] = useState('');
  const two = useMemo(() => splitForSheet(platformKey, blocks), [platformKey, blocks]);
  useLayoutEffect(() => {
    const fit = () => { const b = box.current; const c = inner.current; if (!b || !c) return; const h = c.scrollHeight / zoom; const w = c.scrollWidth / zoom; setZoom(Math.max(0.4, Math.min(1, (b.clientHeight - 8) / h, (b.clientWidth - 8) / w))); };
    fit(); window.addEventListener('resize', fit); return () => window.removeEventListener('resize', fit);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocks]);
  const today = new Date(); const date = `${today.getFullYear()}. ${today.getMonth() + 1}. ${today.getDate()}.`;
  const quiz = Object.entries(log.quiz || {});
  const NAME = { blank: '빈칸 채우기', bug: '틀린 블록 찾기', order: '순서 맞추기' };
  return (
    <div className="ln-sheet-wrap">
      <div className="ln-sheet-bar no-print">
        <button type="button" onClick={onBack}><ChevronLeft className="w-4 h-4" /> 돌아가기</button>
        <p><Camera className="w-4 h-4" aria-hidden="true" /> 이 화면을 갈무리해서 내요. 이름은 이 기기에만 보이고 저장되지 않아요.</p>
      </div>
      <article className="ln-sheet" style={{ '--kit': hardware?.color || '#8ad000' }}>
        <header>
          <div><p>{hardware?.name || ''} · {PLATFORMS[platformKey]?.tool} · {levelName}</p><h3>{title || '내 프로젝트'}</h3>{goal && <em>{goal}</em>}</div>
          <label><span>번호 · 이름</span><input value={who} onChange={(e) => setWho(e.target.value)} placeholder="여기에 써요" maxLength={20} /><time>{date}</time></label>
        </header>
        <div className="ln-sheet-body">
          <div className="ln-sheet-code" ref={box}><div ref={inner} className="ln-sheet-cols" style={{ zoom }}>
            <BlockCanvas platformKey={platformKey} blocks={two ? two.left : blocks} showCategory={false} animate={false} />
            {two && <div className="ln-sheet-cont"><p>{two.into ? `「${two.into}」 안에 이어서` : '이어서'}</p><BlockCanvas platformKey={platformKey} blocks={two.right} showCategory={false} animate={false} /></div>}
          </div></div>
          <aside>
            {thinks.length > 0 && <section><h4>이 조립도에 쓰인 사고</h4><ul className="ln-sheet-th">{thinks.map((x) => <li key={x.k} style={{ '--c': thColor(x.k) }}><CtTile k={x.k} size="sm" /><span>{thOf(x.k).ko}</span></li>)}</ul></section>}
            <section><h4>돌려 본 결과</h4>
              <p>{log.run === 'same' ? '조립도대로 움직였어요.' : log.run === 'fixed' ? `처음엔 달랐지만 스스로 고쳤어요. (${log.fixed})` : log.run === 'diff' ? `조립도와 달랐어요. (${log.fixed || '고치는 중'})` : '아직 교구에서 돌려 보지 않았어요.'}</p>
              {log.predict && <p>돌려 보기 전의 예측: {log.predict === 'same' ? '조립도와 같았어요.' : '조립도와 달라서 다시 읽어 봤어요.'}</p>}
            </section>
            {quiz.length > 0 && <section><h4>더 해 본 도전</h4><ul className="ln-sheet-q">{quiz.map(([k, v]) => <li key={k}><b>{NAME[k]}</b>{v.total > 1 ? ` ${v.total}문제` : ''}{v.hints ? ` · 도움 ${v.hints}번` : ' · 도움 없이'}</li>)}</ul></section>}
          </aside>
        </div>
      </article>
    </div>
  );
}

// ---------- 전체 흐름 ----------
export default function LearnFlow({ platformKey, blocks, title, levelName, goal, tryThis, hardware, thinks, lines, blockCount, start = 'predict', onRestart, onClose }) {
  const plat = PLATFORMS[platformKey];
  const tree = useMemo(() => tagTree(blocks), [blocks]);
  const seed = useMemo(() => [...JSON.stringify(blocks)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 99991, 7), [blocks]);
  const pq = useMemo(() => predictQuiz(platformKey, tree, seed), [platformKey, tree, seed]);
  const cards = useMemo(() => fixCards(platformKey, tree, hardware), [platformKey, tree, hardware]);
  const blanks = useMemo(() => blankQuizzes(platformKey, tree, 3, seed), [platformKey, tree, seed]);
  const bug = useMemo(() => bugQuiz(platformKey, tree, seed), [platformKey, tree, seed]);
  const order = useMemo(() => orderQuiz(platformKey, tree, seed), [platformKey, tree, seed]);
  const fallback = useMemo(() => aiFallback(platformKey, blocks), [platformKey, blocks]);

  const [phase, setPhase] = useState(start === 'predict' && !pq ? (canSim(platformKey) ? 'sim' : 'run') : start === 'sim' && !canSim(platformKey) ? 'wins' : start);
  const [log, setLog] = useState({ predict: null, run: null, fixed: '', quiz: {} });
  const [chosen, setChosen] = useState(-1); // 예측에서 고른 보기
  const [sym, setSym] = useState(null); // 고른 증상
  const [checked, setChecked] = useState([]);
  const [ladder, setLadder] = useState(0); // 0 스스로 · 1 짝에게 · 2 선생님께
  const finishQuiz = (k) => (r) => { setLog((l) => ({ ...l, quiz: { ...l.quiz, [k]: r } })); setPhase('wins'); };

  const [reveal, setReveal] = useState(false); // 예측: 고른 뒤 한 박자 쉬고 조립도의 답을 보여 준다
  const [firstView] = useState(start === 'predict'); // 따라 조립에서 막 넘어온 첫 화면인가 (예측 화면에 있는 동안만 쓴다)
  useEffect(() => { if (chosen < 0) return undefined; const t = setTimeout(() => setReveal(true), calm() ? 0 : 520); return () => clearTimeout(t); }, [chosen]);
  const QUIZ = { blank: '빈칸 채우기', bug: '틀린 블록 찾기', order: '순서 맞추기' };
  const sim = canSim(platformKey);
  const steps = [pq && { k: 'predict', t: '예측하기' }, sim && { k: 'sim', t: '화면에서 실행' }, { k: 'run', t: `${hardware?.name || '교구'}에서 실행` }, (phase === 'fix' || log.run === 'fixed' || log.run === 'diff') && { k: 'fix', t: '스스로 고치기' }, { k: 'wins', t: '오늘 해낸 것' }].filter(Boolean);
  const at = Math.max(0, steps.findIndex((x) => x.k === phase));

  const view = () => {
    if (phase === 'predict' && pq) {
      const picked = chosen >= 0 && reveal ? pq.choices[chosen] : null;
      return (
        <div className="ln-quiz">
          <div className="ln-ask">
            <p className="fp-kicker">돌려 보기 전에</p>
            {pq.show && <Fit className="ln-cond"><BlockCanvas platformKey={platformKey} blocks={[pq.show]} compact showCategory={false} animate={false} /></Fit>}
            <h3>{pq.q[0]}<mark>{pq.q[1]}</mark>{pq.q[2]}</h3>
            <ul className="ln-texts">
              {pq.choices.map((c, i) => <li key={i}><button type="button" disabled={chosen >= 0} className={picked ? (c.ok ? 'ok' : i === chosen ? 'no' : 'dim') : i === chosen ? 'picked' : ''} onClick={() => { setChosen(i); setLog((l) => ({ ...l, predict: c.ok ? 'same' : 'changed' })); }}>{c.text}</button></li>)}
            </ul>
            {picked && (
              <>
                <p className={`ln-say ${picked.ok ? 'ok' : 'tip'}`}>{picked.ok ? <Check className="w-5 h-5" strokeWidth={3} /> : <Lightbulb className="w-5 h-5" />}<span><b>{picked.ok ? '조립도와 같은 예측이에요.' : '조립도는 이렇게 말해요.'}</b> {pq.why} 오른쪽에 켜진 블록을 봐요.</span></p>
                <button type="button" className="ln-go" onClick={() => setPhase(sim ? 'sim' : 'run')}>{sim ? '화면에서 먼저 돌려 보기' : '교구에서 확인하러 가기'} <ArrowRight className="w-4 h-4" /></button>
              </>
            )}
            {!picked && <p className="ln-sub">맞히는 문제가 아니에요. 미리 생각해 두면, 돌렸을 때 무엇이 다른지 보여요.</p>}
          </div>
          <Stage watch={!!picked}><BlockCanvas platformKey={platformKey} blocks={markTree(tree, picked ? { [pq.ask]: 'ask', [pq.focus]: 'good' } : { [pq.ask]: 'ask' })} showCategory={false} animate={false} /></Stage>
        </div>
      );
    }

    if (phase === 'sim' && sim) return <Sim platformKey={platformKey} tree={tree} hardware={hardware} onNext={() => setPhase(log.run ? 'wins' : 'run')} nextLabel={log.run ? '돌아가기' : `${hardware?.name || '교구'}에서 확인하러 가기`} />;

    if (phase === 'run') {
      return (
        <div className="ln-quiz ln-run">
          <div className="ln-ask">
            <h3>이제 <mark>{hardware?.name || '교구'}</mark>에서 실행해 봐요</h3>
            {pq && <p className="ln-expect"><b>조립도대로라면</b>{pq.answer}</p>}
            <p className="ln-sub">실제로 어떻게 움직였나요? 본 대로 골라요.</p>
            <div className="ln-run-btns">
              <button type="button" className="same" onClick={() => { setLog((l) => ({ ...l, run: 'same' })); setPhase('wins'); }}><Check strokeWidth={3} /><span><b>조립도대로 됐어요</b><em>다음으로 가요</em></span></button>
              <button type="button" className="diff" onClick={() => { setLog((l) => ({ ...l, run: 'diff' })); setPhase('fix'); }}><Wrench /><span><b>다르게 됐어요</b><em>스스로 고쳐 봐요</em></span></button>
            </div>
            <p className="ln-links">{sim && <button type="button" onClick={() => setPhase('sim')}>화면에서 다시 돌려 보기</button>}<button type="button" onClick={() => setPhase('wins')}>지금은 교구가 없어요. 건너뛰기</button></p>
          </div>
          <Stage watch="run"><BlockCanvas platformKey={platformKey} blocks={pq ? markTree(tree, { [pq.focus]: 'good' }) : tree} showCategory={false} animate={false} /></Stage>
        </div>
      );
    }

    if (phase === 'fix') {
      const card = cards.find((c) => c.k === sym);
      return (
        <div className="ln-quiz ln-fix">
          <div className="ln-ask">
            {!card ? (
              <>
                <h3>무엇이 <mark>달랐나요?</mark></h3>
                <p className="ln-sub">다르게 움직이는 건 흔한 일이에요. 가장 가까운 것을 골라요.</p>
                <ul className="ln-syms">{cards.map((c, i) => <li key={c.k} style={{ '--i': i }}><button type="button" onClick={() => { setSym(c.k); setChecked([]); setLadder(0); }}>{c.t}<ArrowRight className="w-4 h-4" /></button></li>)}</ul>
                <button type="button" className="ln-skip" onClick={() => setPhase('run')}>다시 실행해 볼게요</button>
              </>
            ) : (
              <>
                <h3>{card.t}</h3>
                <p className="ln-sub">위에서부터 하나씩 살펴보고, 본 것에 표시해요. 오른쪽 조립도와 내 화면을 견주어 봐요.</p>
                <ol className="ln-checks">
                  {card.checks.map((c, i) => <li key={i} className={checked.includes(i) ? 'on' : ''}><button type="button" onClick={() => setChecked((v) => (v.includes(i) ? v.filter((x) => x !== i) : [...v, i]))} aria-pressed={checked.includes(i)}><span>{checked.includes(i) ? <Check className="w-4 h-4" strokeWidth={3} /> : i + 1}</span>{c}</button></li>)}
                </ol>
                {card.note && <p className="ln-note">{card.note}</p>}
                {ladder >= 1 && <p className="ln-ladder"><Users className="w-5 h-5" aria-hidden="true" /><span><b>{ladder === 1 ? '짝에게 보여 줘요' : '선생님께 보여 드려요'}</b>{ladder === 1 ? '조립도와 내 화면을 나란히 놓고, 짝과 위에서부터 한 줄씩 견주어 봐요. 다른 눈이 보면 바로 보일 때가 많아요.' : `"${card.t}", 그리고 위의 세 가지를 살펴봤다고 말씀드려요. 그러면 선생님이 금방 찾으실 수 있어요.`}</span></p>}
                <div className="ln-fix-btns">
                  <button type="button" className="go" onClick={() => { setLog((l) => ({ ...l, run: 'fixed', fixed: card.t })); setPhase('wins'); }}><Check className="w-4 h-4" strokeWidth={3} /> 고쳤어요!</button>
                  {ladder < 2 && <button type="button" disabled={checked.length < card.checks.length} onClick={() => setLadder(ladder + 1)}>{ladder === 0 ? (checked.length < card.checks.length ? `세 가지를 먼저 살펴봐요 ${checked.length}/${card.checks.length}` : '다 봤는데도 안 돼요') : '짝과 봐도 안 돼요'}</button>}
                </div>
                <div className="ln-fix-more">
                  <button type="button" onClick={() => { setLog((l) => ({ ...l, fixed: card.t })); setSym(null); }}>다른 증상 보기</button>
                  <button type="button" onClick={() => { setLog((l) => ({ ...l, fixed: card.t })); setPhase('wins'); }}>나중에 고칠게요</button>
                </div>
              </>
            )}
          </div>
          <Stage watch={`fix${sym || ''}`}><BlockCanvas platformKey={platformKey} blocks={tree} showCategory={false} animate={false} /></Stage>
        </div>
      );
    }

    if (phase === 'blank' && blanks.length) return <Blank platformKey={platformKey} list={blanks} onDone={finishQuiz('blank')} />;
    if (phase === 'bug' && bug) return <Bug platformKey={platformKey} q={bug} goal={goal} onDone={finishQuiz('bug')} />;
    if (phase === 'order' && order) return <Order platformKey={platformKey} q={order} onDone={finishQuiz('order')} />;
    if (phase === 'sheet') return <Sheet platformKey={platformKey} blocks={blocks} title={title} levelName={levelName} hardware={hardware} goal={goal} thinks={thinks} log={log} onBack={() => setPhase('wins')} />;

    // 오늘 내가 해낸 것 + 더 하고 싶으면
    const quizzes = [
      blanks.length && { k: 'blank', t: '빈칸 채우기', d: `가려진 블록 ${blanks.length}개 맞히기` },
      bug && { k: 'bug', t: '틀린 블록 찾기', d: '바뀐 한 군데를 찾아 고치기' },
      order && { k: 'order', t: '순서 맞추기', d: '섞인 블록을 차례대로 놓기' },
    ].filter(Boolean);
    return (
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
          <li style={{ '--i': thinks.length }}><span><Check className="w-5 h-5" strokeWidth={3} /></span><div><b>블록 {blockCount}개를 붙였어요</b><em>{plat?.tool}에 실제로 있는 블록만 썼어요</em></div></li>
          {log.run === 'same' && <li style={{ '--i': thinks.length + 1 }}><span><Check className="w-5 h-5" strokeWidth={3} /></span><div><b>조립도대로 움직였어요</b><em>예측하고, 돌려 보고, 견주었어요</em></div></li>}
          {log.run === 'fixed' && <li style={{ '--i': thinks.length + 1 }}><span><Wrench className="w-5 h-5" /></span><div><b>스스로 고쳤어요</b><em>{log.fixed}</em></div></li>}
          {fallback === true && <li style={{ '--i': thinks.length + 2 }}><span><Check className="w-5 h-5" strokeWidth={3} /></span><div><b>인공지능이 틀릴 때도 생각했어요</b><em>못 알아보면 안전하게 멈춰요</em></div></li>}
          {lines.map(([a, b], i) => <li key={a} style={{ '--i': i + 1 }}><span><Check className="w-5 h-5" strokeWidth={3} /></span><div><b>{a}</b>{b && <em>{b}</em>}</div></li>)}
        </ul>
        {fallback === false && <p className="fp-more ai"><b>생각해 볼 것</b>인공지능이 못 알아보거나 잘못 알아보면 어떻게 될까요? "인식이 안 되면 멈추기"를 더해 봐요.</p>}
        {tryThis && <p className="fp-more"><b>한 걸음 더</b>{tryThis}</p>}
        {quizzes.length > 0 && (
          <>
            <p className="fp-think-h">더 하고 싶으면 · 골라서 도전</p>
            <ul className="ln-quizzes">
              {quizzes.map((q) => <li key={q.k}><button type="button" onClick={() => setPhase(q.k)} className={log.quiz[q.k] ? 'done' : ''}><b>{q.t}{log.quiz[q.k] && <Check className="w-4 h-4" strokeWidth={3} />}</b><em>{q.d}</em></button></li>)}
            </ul>
          </>
        )}
        <div className="fp-done-btns">
          <button type="button" className="go" onClick={() => setPhase('sheet')}><Camera className="w-4 h-4" /> 제출용 한 장 보기</button>
          {sim && <button type="button" onClick={() => setPhase('sim')}><Play className="w-4 h-4" /> 가상 주행</button>}
        {log.run !== 'same' && log.run !== 'fixed' && <button type="button" onClick={() => setPhase(pq && !log.predict ? 'predict' : 'run')}>교구에서 돌려 보기</button>}
          <button type="button" onClick={onRestart}><RotateCcw className="w-4 h-4" /> 처음부터 다시</button>
          <button type="button" onClick={onClose}>조립도로 돌아가기</button>
        </div>
      </div>
    );
  };

  return (
    <div className={`ln-root ${firstView && phase === 'predict' ? 'ln-first' : ''}`}>
      {phase !== 'sheet' && <Rail steps={steps} at={at} quiz={QUIZ[phase]} onQuit={() => setPhase('wins')} />}
      <div key={`${phase}:${sym || ''}`} className="ln-phase">{view()}</div>
    </div>
  );
}
