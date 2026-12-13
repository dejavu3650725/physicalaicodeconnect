import React, { createContext, useContext } from 'react';

// 스스로 배우기 화면에서 블록을 눌러 고를 때 쓴다 (평소에는 비어 있다)
const PickCtx = createContext(null);
import { PLATFORMS, getBlockDef } from '../blocks/engine.js';

/**
 * 블록 트리 → 실제 도구(엔트리/메이크코드/스파이크) 모양의 블록 조립도 렌더링
 */
export default function BlockCanvas({ platformKey, blocks, animate = true, compact = false, showCategory = true, onPick = null }) {
  const plat = PLATFORMS[platformKey];
  if (!plat) return null;
  return (
    <PickCtx.Provider value={onPick}>
    <div className={`bk-canvas bk-theme-${plat.theme} ${compact ? 'bk-compact' : ''} ${animate ? 'bk-anim' : ''} ${onPick ? 'bk-pickable' : ''}`}>
      {(!blocks || blocks.length === 0) && <div className="text-slate-500 text-sm font-semibold">블록이 없습니다.</div>}
      {blocks?.map((b, i) => (
        <div className="bk-stack" key={i} style={{ animationDelay: `${i * 80}ms` }}>
          <Stack platformKey={platformKey} blocks={[b]} showCategory={showCategory} isTop />
        </div>
      ))}
    </div>
    </PickCtx.Provider>
  );
}

function Stack({ platformKey, blocks, showCategory, isTop }) {
  return (
    <>
      {blocks.map((b, i) => (
        <Block key={i} platformKey={platformKey} node={b} showCategory={showCategory} isLast={i === blocks.length - 1 && !isTop} delay={i} />
      ))}
    </>
  );
}

function colorVars(platformKey, def) {
  const c = PLATFORMS[platformKey].colors[def?.cat] || { fill: '#64748b', dark: '#475569' };
  return { '--bk-fill': c.fill, '--bk-dark': c.dark, '--bk-text': c.text || '#fff' };
}

function Block({ platformKey, node, showCategory, isLast, delay = 0 }) {
  const def = getBlockDef(platformKey, node.type);
  const onPick = useContext(PickCtx);
  if (!def) return <div className="bk-block" style={{ '--bk-fill': '#94a3b8', '--bk-dark': '#64748b' }}>알 수 없는 블록: {node.type}</div>;
  const style = { ...colorVars(platformKey, def), animationDelay: `${delay * 60}ms` };
  const catLabel = PLATFORMS[platformKey].colors[def.cat]?.label;
  const content = <Caption platformKey={platformKey} def={def} node={node} />;
  const tag = showCategory && catLabel ? <span className="bk-tag">{catLabel}</span> : null;
  const ai = def.cat === 'ai' ? ' bk-ai' : ''; // 인공지능 꾸러미 블록 (첫 화면에서 돋보이게)
  const now = (node._now ? ' bk-now' : '') + ai + (node._mark ? ` bk-m-${node._mark}` : ''); // 따라 조립에서 방금 붙인 블록 · 스스로 배우기의 표시
  const pick = onPick && node._id ? { onClick: (e) => { e.stopPropagation(); onPick(node); }, role: 'button', tabIndex: 0, onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); onPick(node); } } } : {};
  // 빈칸 — 무엇이 들어갈지 맞히는 자리
  if (node._hole) return def.shape === 'boolean' || def.shape === 'value' ? <span className="bk-bool bk-hole" aria-label="빈칸">?</span> : <div className={`bk-block bk-hole ${isLast ? 'bk-cap-end' : ''}`} aria-label="빈칸">여기에 들어갈 블록은?</div>;

  if (def.shape === 'value') return <span className={`bk-value${now}`} style={style} {...pick}>{content}</span>;
  if (def.shape === 'boolean') return <span className={`bk-bool${now}`} style={style} {...pick}>{content}</span>;

  if (def.shape === 'hat') {
    return (
      <div className="bk-c" style={style}>
        <div className={`bk-block bk-hat${now}`} style={style} {...pick}>{tag}{content}</div>
        <Arm platformKey={platformKey} blocks={node.children} showCategory={showCategory} hat />
      </div>
    );
  }
  if (def.shape === 'c' || def.shape === 'c_else') {
    return (
      <div className={`bk-c ${isLast ? 'bk-cap-end' : ''}`} style={style}>
        <div className={`bk-block${now}`} style={style} {...pick}>{tag}{content}</div>
        <Arm platformKey={platformKey} blocks={node.children} showCategory={showCategory} />
        {def.shape === 'c_else' && (
          <>
            <div className="bk-else">{def.tplElse || '아니면'}</div>
            <Arm platformKey={platformKey} blocks={node.elseChildren} showCategory={showCategory} />
          </>
        )}
        <div className="bk-foot" />
      </div>
    );
  }
  return <div className={`bk-block ${isLast ? 'bk-cap-end' : ''}${now}`} style={style} data-text {...pick}>{tag}{content}</div>;
}

function Arm({ platformKey, blocks, showCategory, hat }) {
  return (
    <div className="bk-arm">
      <div className="bk-armbar" />
      <div className="bk-inner">
        {blocks && blocks.length ? <Stack platformKey={platformKey} blocks={blocks} showCategory={showCategory} /> : <span className="bk-inner-empty" aria-label="비어 있는 칸">{hat ? '여기에 블록을 넣어요' : ''}</span>}
      </div>
    </div>
  );
}

/** 템플릿 문자열을 토큰으로 나눠 필드/드롭다운/중첩 블록으로 렌더링 */
function Caption({ platformKey, def, node }) {
  const parts = def.tpl.split(/(%[A-Z_0-9]+)/g).filter((s) => s !== '');
  return (
    <>
      {parts.map((p, i) => {
        if (!p.startsWith('%')) return <span key={i}>{p.trim()}</span>;
        const key = p.slice(1);
        const pdef = def.params?.[key];
        if (!pdef) return null;
        const v = node.params?.[key];
        if (pdef.kind === 'dropdown') {
          const opt = (pdef.options || []).find((o) => o[1] === v);
          if (pdef.fixed) return <span key={i}>{opt ? opt[0] : String(v ?? pdef.def)}</span>; // 실제 블록에서는 글자인 자리
          return <span key={i} className="bk-dd">{opt ? opt[0] : String(v ?? pdef.def)}</span>;
        }
        if (pdef.kind === 'variable') return <span key={i} className="bk-var">{String(v ?? pdef.def)}</span>;
        if (v && typeof v === 'object') return <Block key={i} platformKey={platformKey} node={v} showCategory={false} />;
        if (pdef.kind === 'boolean') return <span key={i} className="bk-bool-empty" />;
        return <span key={i} className="bk-field">{String(v ?? pdef.def ?? '')}</span>;
      })}
    </>
  );
}
