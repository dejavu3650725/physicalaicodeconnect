import React, { useMemo, useState } from 'react';
import { THINKING, TH_AREAS, TH_NOTE, TH_REFS, detectThinking, thArea, thColor, thOf } from '../lib/thinking.js';

/**
 * 코드 커넥트 사고 지도 — 사고 칸.
 * 위에 영역(감지 · 판단 · 짜임 · 움직임과 연결), 가운데 두 글자 기호, 아래 이름. 색은 영역 색.
 */
export function CtTile({ k, on = false, dim = false, onClick, size = 'md' }) {
  const d = thOf(k);
  if (!d) return null;
  const Tag = onClick ? 'button' : 'span';
  return (
    <Tag type={onClick ? 'button' : undefined} onClick={onClick} aria-pressed={onClick ? on : undefined} aria-label={onClick ? `${thArea(k)?.name} · ${d.ko}` : undefined}
      className={`ct-tile ct-${size} ${on ? 'on' : ''} ${dim ? 'dim' : ''}`} style={{ '--c': thColor(k) }}>
      <i>{thArea(k)?.name.slice(0, 3)}</i><b>{d.sym}</b><span>{d.ko}</span>
    </Tag>
  );
}

/** 조립도에서 가려낸 사고 (두드러진 것부터) */
export function useThinking(platformKey, blocks) {
  return useMemo(() => detectThinking(platformKey, blocks), [platformKey, blocks]);
}

/**
 * 해설 카드 안 — "이 조립도에서 쓰인 사고".
 * 두드러진 다섯 개를 먼저 보여 주고, 나머지는 펼쳐서 본다. 칸을 누르면 뜻 · 어느 블록에서 보이는지 · 물어볼 질문.
 */
export function CtStrip({ platformKey, blocks }) {
  const all = useThinking(platformKey, blocks);
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState(null);
  if (!all.length) return null;
  const shown = open ? all : all.slice(0, 5);
  const cur = all.find((x) => x.k === pick) || all[0];
  const d = thOf(cur.k);
  return (
    <div className="ct-strip">
      <p className="ct-h"><b>이 조립도에서 쓰인 사고</b><span>{all.length}가지</span></p>
      <div className="ct-row">
        {shown.map((x) => <CtTile key={x.k} k={x.k} on={x.k === cur.k} onClick={() => setPick(x.k)} />)}
        {all.length > 5 && <button type="button" className="ct-more no-print" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? '접기' : `+${all.length - 5}`}</button>}
      </div>
      <div className="ct-detail" key={cur.k} style={{ '--c': thColor(cur.k) }}>
        <p className="ct-name"><b>{d.ko}</b><span>{thArea(cur.k)?.name} · {d.en}</span></p>
        <p className="ct-mean">{d.mean}</p>
        <dl>
          <div><dt>여기서 보여요</dt><dd>{cur.why}</dd></div>
          <div><dt>이렇게 물어보세요</dt><dd>{d.ask}</dd></div>
        </dl>
      </div>
      <p className="ct-src">블록에 그 사고가 쓰였다는 표시예요. 학생의 사고력을 판정한 것은 아니에요. {TH_NOTE} 참고: {TH_REFS}</p>
    </div>
  );
}

/** 수업안 위 — 이 수업에서 지켜볼 사고 세 가지와 관찰 질문 */
export function CtWatch({ platformKey, blocks }) {
  const all = useThinking(platformKey, blocks).slice(0, 3);
  if (!all.length) return null;
  return (
    <div className="ct-watch card p-5 md:p-6">
      <h3 className="font-extrabold text-slate-800">이 수업에서 지켜볼 사고</h3>
      <p className="text-sm text-slate-500 mt-1">조립하는 동안 모둠을 돌며 물어보세요. 답하는 말에서 사고가 드러나요.</p>
      <ul>
        {all.map((x) => { const d = thOf(x.k); return (
          <li key={x.k} style={{ '--c': thColor(x.k) }}>
            <CtTile k={x.k} size="sm" />
            <div><b>{d.ko}</b><span>{x.why}에서</span><p>{d.ask}</p></div>
          </li>
        ); })}
      </ul>
      <p className="ct-src">{TH_NOTE} 참고: {TH_REFS}</p>
    </div>
  );
}

/** 사고 지도 — 네 영역. on: 켜 둘 열쇠들(없으면 전부 켠다) */
export function CtTable({ on = null }) {
  const [pick, setPick] = useState('cond');
  const d = thOf(pick);
  const lit = on ? new Set(on) : null;
  return (
    <div className="ct-table">
      <div className="ct-table-grid">
        {TH_AREAS.map((a) => (
          <div key={a.id} className="ct-table-row" style={{ '--c': a.color }}>
            <p><b>{a.name}</b><span>{a.sub}</span></p>
            <div>{THINKING.filter((x) => x.a === a.id).map((x) => <CtTile key={x.k} k={x.k} size="lg" on={x.k === pick} dim={lit ? !lit.has(x.k) : false} onClick={() => setPick(x.k)} />)}</div>
          </div>
        ))}
      </div>
      <aside className="ct-table-panel" key={pick} style={{ '--c': thColor(pick) }} aria-live="polite">
        <p className="ct-name"><b>{d.ko}</b><span>{thArea(pick)?.name} · {d.en}</span></p>
        <p className="ct-mean">{d.mean}</p>
        <dl>
          <div><dt>조립도에서는</dt><dd>{d.see}</dd></div>
          <div><dt>아이의 말로</dt><dd>{d.kid}</dd></div>
          <div><dt>이렇게 물어보세요</dt><dd>{d.ask}</dd></div>
        </dl>
      </aside>
    </div>
  );
}
