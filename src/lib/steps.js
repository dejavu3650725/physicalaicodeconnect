// 조립도 → 붙이는 순서 · 블록 이름 (따라 조립과 스스로 배우기 화면이 같이 쓴다)
import { getBlockDef, PLATFORMS } from '../blocks/engine.js';

export const slotKeys = (def) => (def?.tpl?.match(/%([A-Z_0-9]+)/g) || []).map((k) => k.slice(1));
/** 칸에 끼운 블록을 뺀 껍데기 (꺼낸 블록 칸·빈 칸 표시용) */
export const shell = (b) => ({ ...b, params: Object.fromEntries(Object.entries(b.params || {}).map(([k, v]) => [k, v && typeof v === 'object' ? undefined : v])), children: undefined, elseChildren: undefined, _now: false });

/** 블록 한 개의 이름 — 칸에 끼운 블록은 빈 칸 기호(육각형 ◇ · 동그라미 ○)로 */
export function plain(platformKey, b) {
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

