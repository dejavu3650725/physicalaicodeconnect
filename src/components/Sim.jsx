import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Pause, Play, RotateCcw } from 'lucide-react';
import BlockCanvas from './BlockCanvas.jsx';
import { getBlockDef } from '../blocks/engine.js';
import { listNodes } from '../lib/learn.js';
import { ARENA, HAM, LED, createSim, defaultWorld, simNeeds } from '../lib/sim.js';

/**
 * 가상 주행 — 조립도를 화면의 바닥 위에서 먼저 돌려 본다 (교구에 올리기 전에, 또는 교구가 모자랄 때).
 * 블록의 동작은 lib/sim.js 가 엔트리의 햄스터 구현을 따라 계산하고, 여기서는 그 결과를 위에서 내려다본 그림으로 보여 준다.
 * 왼쪽: 실행 단추 · 지금 실행 중인 블록 · 손 모양(인공지능 블록을 쓸 때) · 센서 값 · 변수.  오른쪽: 바닥.
 * 장애물은 끌어서 옮길 수 있다 — "어디에 두면 어떻게 될까"를 스스로 해 보게.
 */

const S = 10; // 1cm = 10 눈금
const deg = (th) => (-th * 180) / Math.PI;
const bare = (b) => ({ ...b, children: undefined, elseChildren: undefined, _mark: undefined });

export const canSim = (platformKey) => platformKey === 'entry-hamster';

export default function Sim({ platformKey, tree, hardware, onNext, nextLabel = '교구에서 확인하러 가기' }) {
  const needs = useMemo(() => simNeeds(platformKey, tree), [platformKey, tree]);
  const byId = useMemo(() => Object.fromEntries(listNodes(platformKey, tree).map((x) => [x.node._id, x.node])), [platformKey, tree]);
  const world = useRef(defaultWorld(needs));
  const sim = useRef(null);
  if (!sim.current) sim.current = createSim(platformKey, tree, world.current);
  const [, setTick] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [began, setBegan] = useState(false);
  const [gesture, setGesture] = useState('none');
  const [cls, setCls] = useState('');
  const svg = useRef(null);
  const drag = useRef(null);
  const overrun = useRef(0); // 블록이 다 끝난 뒤에도 바퀴가 도는 시간

  const st = sim.current.state;
  const sens = sim.current.sensors();
  const coasting = st.done && (st.L !== 0 || st.R !== 0);
  const finished = st.done && !coasting;

  useEffect(() => { sim.current.input.gesture = gesture; }, [gesture]);
  useEffect(() => { sim.current.input.cls = cls; }, [cls]);

  useEffect(() => {
    if (!playing) return undefined;
    let raf = 0; let last = performance.now(); let acc = 0;
    const loop = (now) => {
      acc += Math.min(0.1, (now - last) / 1000) * speed; last = now;
      const s = sim.current;
      while (acc >= 1 / 60) {
        s.step(); acc -= 1 / 60;
        if (s.state.done) {
          if (s.state.L === 0 && s.state.R === 0) { setPlaying(false); break; }
          overrun.current += 1 / 60; if (overrun.current > 6) { setPlaying(false); break; }
        }
      }
      setTick((n) => n + 1);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed]);

  const reset = () => { sim.current = createSim(platformKey, tree, world.current); sim.current.input.gesture = gesture; sim.current.input.cls = cls; overrun.current = 0; setPlaying(false); setBegan(false); setTick((n) => n + 1); };
  const toggle = () => { if (finished || overrun.current > 6) { reset(); setBegan(true); setPlaying(true); return; } setBegan(true); setPlaying((v) => !v); };

  // 장애물 끌기
  const toCm = (e) => { const r = svg.current.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * ARENA.w, ((e.clientY - r.top) / r.height) * ARENA.h]; };
  const down = (i) => (e) => { const [x, y] = toCm(e); const b = world.current.obstacles[i]; drag.current = { i, dx: x - b.x, dy: y - b.y }; e.currentTarget.setPointerCapture?.(e.pointerId); };
  const move = (e) => { if (!drag.current) return; const [x, y] = toCm(e); const b = world.current.obstacles[drag.current.i]; b.x = Math.max(0, Math.min(ARENA.w - b.w, x - drag.current.dx)); b.y = Math.max(0, Math.min(ARENA.h - b.h, y - drag.current.dy)); setTick((n) => n + 1); };
  const up = () => { drag.current = null; };

  const cur = st.cur.map((id) => byId[id]).filter(Boolean);
  const gdef = getBlockDef(platformKey, 'ai_hand_gesture')?.params?.G?.options || [];
  const gestures = [['손 없음', 'none'], ...gdef.filter((o) => needs.gestures.includes(o[1]))];
  const skipped = needs.skipped.map((id) => getBlockDef(platformKey, id)?.tpl.replace(/%[A-Z_0-9]+/g, '○').replace(/\s+/g, ' ').trim()).filter(Boolean);
  const track = world.current.track;
  const ray = (p) => { const d = Math.min(p.d, HAM.RANGE); return { x1: p.ox * S, y1: p.oy * S, x2: (p.ox + Math.cos(st.th) * d) * S, y2: (p.oy - Math.sin(st.th) * d) * S, hot: p.v > 40 }; };
  const glow = (c) => (c ? { fill: LED[c], filter: `drop-shadow(0 0 6px ${LED[c]})` } : { fill: '#cbd5e1' });

  return (
    <div className="ln-quiz ln-sim">
      <div className="ln-ask">
        <h3>화면에서 <mark>먼저 돌려 봐요</mark></h3>
        <p className="ln-sub">엔트리의 {hardware?.name || '햄스터'} 블록이 하는 일 그대로 움직여요.{world.current.obstacles.length > 0 && ' 장애물은 끌어서 옮길 수 있어요.'}</p>

        <div className="sim-ctrl">
          <button type="button" className="go" onClick={toggle}>{playing ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}{playing ? '멈춤' : finished ? '다시 실행' : began ? '이어서' : '실행'}</button>
          <button type="button" onClick={reset} disabled={!began}><RotateCcw className="w-4 h-4" /> 처음부터</button>
          <span className="sim-speed" role="group" aria-label="빠르기">{[1, 2, 4].map((v) => <button key={v} type="button" className={speed === v ? 'on' : ''} onClick={() => setSpeed(v)} aria-pressed={speed === v}>{v}배</button>)}</span>
        </div>

        <div className="sim-now" aria-live="off">
          <p>{finished ? '끝까지 실행했어요' : coasting ? '블록은 끝났는데 바퀴가 아직 돌아요' : began ? '방금 실행한 블록' : '실행을 누르면 여기에 방금 실행한 블록이 보여요'}</p>
          <div>{!finished && cur.slice(0, 2).map((b) => <BlockCanvas key={b._id} platformKey={platformKey} blocks={[bare(b)]} compact showCategory={false} animate={false} />)}</div>
          {coasting && <em>「정지하기」가 없으면 실제 햄스터도 계속 가요.</em>}
        </div>

        {needs.gestures.length > 0 && (
          <div className="sim-in">
            <p>카메라 앞의 손 <em>눌러서 바꿔요</em></p>
            <div>{gestures.map(([label, v]) => <button key={v} type="button" className={gesture === v ? 'on' : ''} onClick={() => setGesture(v)} aria-pressed={gesture === v}>{label}</button>)}</div>
          </div>
        )}
        {needs.classes.length > 0 && (
          <div className="sim-in">
            <p>모델의 분류 결과 <em>눌러서 바꿔요</em></p>
            <div>{[['없음', ''], ...needs.classes.map((c) => [c, c])].map(([label, v]) => <button key={v} type="button" className={cls === v ? 'on' : ''} onClick={() => setCls(v)} aria-pressed={cls === v}>{label}</button>)}</div>
          </div>
        )}
        {needs.keys.length > 0 && (
          <div className="sim-in">
            <p>글쇠 <em>누르고 있는 동안</em></p>
            <div>{needs.keys.map((k) => <button key={k} type="button" onPointerDown={() => { sim.current.input.keys.add(k); sim.current.press(k); setBegan(true); setPlaying(true); }} onPointerUp={() => sim.current.input.keys.delete(k)} onPointerLeave={() => sim.current.input.keys.delete(k)}>{k}</button>)}</div>
          </div>
        )}

        <dl className="sim-read">
          <div><dt>시간</dt><dd>{st.t.toFixed(1)}<i>초</i></dd></div>
          <div><dt>간 거리</dt><dd>{st.dist.toFixed(1)}<i>cm</i></dd></div>
          <div><dt>바퀴</dt><dd>{Math.round(st.L)}<i>·</i>{Math.round(st.R)}</dd></div>
          {needs.prox && <div className={sens.leftProximity.v > 40 || sens.rightProximity.v > 40 ? 'hot' : ''}><dt>근접 센서</dt><dd>{sens.leftProximity.v}<i>·</i>{sens.rightProximity.v}</dd></div>}
          {needs.floor && <div><dt>바닥 센서</dt><dd>{sens.leftFloor}<i>·</i>{sens.rightFloor}</dd></div>}
          {needs.vars.map((v) => <div key={v}><dt>{v}</dt><dd>{String(st.vars[v] ?? '–')}</dd></div>)}
        </dl>

        {skipped.length > 0 && <p className="sim-note"><b>가상 주행이 건너뛰는 블록</b>{skipped.map((t) => `「${t}」`).join(' ')}</p>}
        <p className="sim-fact">블록의 동작(바퀴 값 · 시간 · LED 색 · 삐 소리 길이)은 엔트리의 햄스터 구현 그대로예요. 간 거리와 도는 각도, 센서 값은 어림한 것이라 실제 햄스터와 다를 수 있어요. 소리는 그림으로만 보여 줘요.</p>
        <button type="button" className="ln-go" onClick={onNext}>{nextLabel} <ArrowRight className="w-4 h-4" /></button>
      </div>

      <div className="ln-stage sim-stage">
        <div className="sim-floor">
          <svg ref={svg} viewBox={`0 0 ${ARENA.w * S} ${ARENA.h * S}`} onPointerMove={move} onPointerUp={up} onPointerLeave={up} role="img" aria-label="가상 주행 바닥을 위에서 본 모습">
            <defs>
              <pattern id="sim-grid" width={5 * S} height={5 * S} patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r="1.5" fill="#cfd6e6" /></pattern>
            </defs>
            <rect width={ARENA.w * S} height={ARENA.h * S} rx="14" fill="#fff" />
            <rect width={ARENA.w * S} height={ARENA.h * S} rx="14" fill="url(#sim-grid)" />
            {track && <rect x={(track.cx - track.rx - track.r) * S} y={(track.cy - track.ry - track.r) * S} width={(track.rx + track.r) * 2 * S} height={(track.ry + track.r) * 2 * S} rx={track.r * S} fill="none" stroke="#0b1220" strokeWidth={1.8 * S} />}
            <circle cx={st.trail[0][0] * S} cy={st.trail[0][1] * S} r="26" fill="none" stroke="#94a3b8" strokeWidth="2" strokeDasharray="4 6" />
            <polyline points={st.trail.map(([x, y]) => `${(x * S).toFixed(1)},${(y * S).toFixed(1)}`).join(' ')} fill="none" stroke="#84cc16" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" opacity=".85" />
            {world.current.obstacles.map((b, i) => (
              <g key={i} className="sim-box" onPointerDown={down(i)}>
                <rect x={b.x * S} y={b.y * S} width={b.w * S} height={b.h * S} rx="8" fill="#0b1220" />
                <rect x={b.x * S + 5} y={b.y * S + 5} width={b.w * S - 10} height={b.h * S - 10} rx="5" fill="none" stroke="rgba(255,255,255,.22)" strokeWidth="2" strokeDasharray="5 6" />
                {[-1, 0, 1].map((k) => <circle key={k} cx={(b.x + b.w / 2) * S} cy={(b.y + b.h / 2) * S + k * 9} r="2.2" fill="rgba(255,255,255,.5)" />)}
                {!began && <text className="sim-hint" x={(b.x + b.w / 2) * S} y={b.y * S - 10} textAnchor="middle">끌어서 옮겨요</text>}
              </g>
            ))}
            {needs.prox && [ray(sens.leftProximity), ray(sens.rightProximity)].map((r, i) => <line key={i} x1={r.x1} y1={r.y1} x2={r.x2} y2={r.y2} stroke={r.hot ? '#ef4444' : '#38bdf8'} strokeWidth={r.hot ? 3 : 2} strokeDasharray="3 7" strokeLinecap="round" opacity={r.hot ? 0.95 : 0.55} />)}
            <g transform={`translate(${st.x * S} ${st.y * S}) rotate(${deg(st.th)})`} className={st.blocked ? 'sim-bot blocked' : 'sim-bot'}>
              {st.buzz > 0 && <circle key={st.beeps} className="sim-beep" r="26" fill="none" stroke="#0b1220" strokeWidth="3" />}
              <rect x={-HAM.L * S / 2 + 4} y={-HAM.W * S / 2 - 4} width="20" height="7" rx="3" fill="#0b1220" />
              <rect x={-HAM.L * S / 2 + 4} y={HAM.W * S / 2 - 3} width="20" height="7" rx="3" fill="#0b1220" />
              <rect x={-HAM.L * S / 2} y={-HAM.W * S / 2} width={HAM.L * S} height={HAM.W * S} rx="9" fill="#fff" stroke="#0b1220" strokeWidth="2.5" />
              <rect x={-HAM.L * S / 2 + 5} y={-HAM.W * S / 2 + 5} width="9" height={HAM.W * S - 10} rx="4" fill={hardware?.color || '#8ad000'} opacity=".9" />
              <path d={`M ${HAM.L * S / 2 - 15} -5 L ${HAM.L * S / 2 - 7} 0 L ${HAM.L * S / 2 - 15} 5`} fill="none" stroke="#0b1220" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx={HAM.L * S / 2 - 6} cy={-HAM.W * S / 2 + 7} r="4.5" stroke="#0b1220" strokeWidth="1.5" style={glow(st.ledL)} />
              <circle cx={HAM.L * S / 2 - 6} cy={HAM.W * S / 2 - 7} r="4.5" stroke="#0b1220" strokeWidth="1.5" style={glow(st.ledR)} />
            </g>
            <g className="sim-scale" transform={`translate(${2 * S} ${(ARENA.h - 2.2) * S})`}><path d={`M0 -5 V0 H${10 * S} V-5`} fill="none" stroke="#536176" strokeWidth="2" /><text x={5 * S} y="-8" textAnchor="middle">10 cm</text></g>
          </svg>
          {st.say && <p className={`sim-say ${st.think ? 'think' : ''}`} style={{ left: `${(st.x / ARENA.w) * 100}%`, top: `${(st.y / ARENA.h) * 100}%` }}>{st.say}</p>}
          {st.buzz > 0 && <p className="sim-say beep" style={{ left: `${(st.x / ARENA.w) * 100}%`, top: `${(st.y / ARENA.h) * 100}%` }}>삐</p>}
          {needs.ai && <p className={`sim-cam ${st.cam ? 'on' : ''}`}><i />{st.cam ? '카메라 켜짐' : '카메라 꺼짐'}{st.rec.hand ? ' · 손 인식 중' : ''}</p>}
          {finished && <p className="sim-end">끝까지 실행했어요 <b>{st.t.toFixed(1)}초</b><b>{st.dist.toFixed(1)}cm</b></p>}
          {!began && <button type="button" className="sim-start" onClick={toggle}><Play className="w-7 h-7" /><span>눌러서 실행</span></button>}
        </div>
      </div>
    </div>
  );
}
