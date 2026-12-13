// ============================================================
// 스스로 배우기 — 선생님을 부르지 않고도 끝까지 갈 수 있게 하는 과제와 도움.
//
// 아이마다 아이디어가 달라 조립도도 다르다. 그래서 과제는 미리 써 둔 문제가 아니라
// 그 아이의 조립도에서 바로 뽑는다: 예측 문제 · 빈칸 · 틀린 블록 찾기 · 순서 맞추기 · 스스로 고치기 카드.
// 모든 과제는 정답을 조립도 자체가 갖고 있어 그 자리에서 맞고 틀림을 알려 줄 수 있다.
// ============================================================
import { getBlockDef, PLATFORMS } from '../blocks/engine.js';
import { slotKeys } from './steps.js';
import { hasAiFallback, isAI, isCondition, isLoop, profileTree } from './levelRules.js';

// ---------- 조립도 다루기 ----------
/** 조립도를 통째로 베끼며 모든 블록(칸에 끼운 블록 포함)에 번호표 _id 를 붙인다. fn(node) 로 바꿔 끼울 수도 있다. */
export function tagTree(blocks, fn = null) {
  let n = 0;
  const one = (b) => {
    n += 1;
    let c = { ...b, _id: n, params: { ...(b.params || {}) } };
    for (const [k, v] of Object.entries(c.params)) if (v && typeof v === 'object' && v.type) c.params[k] = one(v);
    if (b.children) c.children = b.children.map(one);
    if (b.elseChildren) c.elseChildren = b.elseChildren.map(one);
    if (fn) c = fn(c) || c;
    return c;
  };
  return (blocks || []).map(one);
}

/** 번호표가 붙은 조립도를 훑어 낱개 목록으로: { node, def, parent, list, index, slotOf, depth } */
export function listNodes(platformKey, tree) {
  const out = [];
  const slots = (b, depth) => {
    for (const v of Object.values(b.params || {})) {
      if (!v || typeof v !== 'object' || !v.type) continue;
      out.push({ node: v, def: getBlockDef(platformKey, v.type), parent: b, slotOf: b, depth });
      slots(v, depth);
    }
  };
  const walk = (list, parent, depth, branch) => (list || []).forEach((b, index) => {
    out.push({ node: b, def: getBlockDef(platformKey, b.type), parent, list, index, branch, depth });
    slots(b, depth);
    walk(b.children, b, depth + 1, 'in');
    walk(b.elseChildren, b, depth + 1, 'else');
  });
  walk(tree, null, 0, '');
  return out.filter((x) => x.def);
}

const withNode = (tree, id, patch) => tagKeep(tree, (c) => (c._id === id ? { ...c, ...patch } : c));
/** 번호표를 그대로 둔 채 베끼기 */
function tagKeep(blocks, fn) {
  const one = (b) => {
    let c = { ...b, params: { ...(b.params || {}) } };
    for (const [k, v] of Object.entries(c.params)) if (v && typeof v === 'object' && v.type) c.params[k] = one(v);
    if (b.children) c.children = b.children.map(one);
    if (b.elseChildren) c.elseChildren = b.elseChildren.map(one);
    return fn(c) || c;
  };
  return (blocks || []).map(one);
}
export const markTree = (tree, marks) => tagKeep(tree, (c) => (marks[c._id] ? { ...c, _mark: marks[c._id] } : c));

// 같은 조립도에서는 늘 같은 문제가 나오게 (다시 그려도 바뀌지 않게) 씨앗으로 섞는다
function rng(seed) { let s = (seed * 2654435761) % 4294967296 || 1; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; }
function shuffle(list, seed) { const r = rng(seed + 7); const a = [...list]; for (let i = a.length - 1; i > 0; i -= 1) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const isHat = (d) => d?.shape === 'hat';
const isC = (d) => d?.shape === 'c' || d?.shape === 'c_else';
const isStack = (d) => d && !isHat(d) && !isC(d) && d.shape !== 'value' && d.shape !== 'boolean';
const catOf = (platformKey, def) => PLATFORMS[platformKey]?.colors?.[def?.cat]?.label || '블록';
/** 블록의 글 — 칸에 끼운 블록까지 풀어서 읽는다 */
function text(platformKey, b) {
  const def = getBlockDef(platformKey, b.type);
  if (!def) return b.type;
  return def.tpl.replace(/%([A-Z_0-9]+)/g, (_, key) => {
    const pd = def.params?.[key]; const v = b.params?.[key];
    if (!pd) return '';
    if (pd.kind === 'dropdown') return (pd.options?.find((o) => o[1] === v) || pd.options?.find((o) => o[1] === pd.def) || pd.options?.[0] || [v ?? pd.def])[0];
    if (v && typeof v === 'object') return text(platformKey, v);
    if (pd.kind === 'boolean') return '◇';
    return String(v ?? pd.def ?? '');
  }).replace(/▼/g, '').replace(/\s+/g, ' ').trim();
}
const bare = (b) => ({ ...b, children: undefined, elseChildren: undefined });
/** 꾸러미에서 막 꺼낸 모습의 블록 (고르는 칸은 첫 보기로) */
const fresh = (d) => ({ type: d.id, params: Object.fromEntries(Object.entries(d.params || {}).filter(([, pd]) => pd.kind === 'dropdown').map(([k, pd]) => [k, pd.options?.find((o) => o[1] === pd.def)?.[1] ?? pd.options?.[0]?.[1]])) });
const WAIT = /^(wait|pause)/;

// ---------- ① 예측 ----------
/**
 * 돌려 보기 전에 묻는 한 문제. 조건이 있으면 "그 조건이 맞을 때 무엇을 하나", 없으면 "맨 처음에 무엇을 하나".
 * 반환: { q, focus(번호표), choices: [{ text, ok }], answer, why } 또는 null
 */
export function predictQuiz(platformKey, tree, seed = 1) {
  const nodes = listNodes(platformKey, tree);
  const acts = (list) => (list || []).filter((b) => { const d = getBlockDef(platformKey, b.type); return d && !WAIT.test(d.id) && isStack(d); });
  const say = (list) => acts(list).slice(0, 2).map((b) => text(platformKey, b)).join(' → ');
  const cond = nodes.find((x) => isCondition(x.def) && acts(x.node.children).length && x.node.params?.COND?.type);
  let q, focus, answer, wrong = [], why, show = null, ask = 0;
  if (cond) {
    const c = text(platformKey, cond.node.params.COND);
    q = ['노란 테두리 블록의 조건이 ', '맞을 때', ', 무슨 일이 일어날까요?']; show = cond.node.params.COND; ask = cond.node._id; void c; // 육각형 블록은 테두리가 잘려서, 그 블록을 품은 조건 블록에 표시한다
    focus = cond.node._id; answer = say(cond.node.children);
    if (acts(cond.node.elseChildren).length) wrong.push(say(cond.node.elseChildren));
    nodes.filter((x) => (isCondition(x.def) || isLoop(x.def) || isHat(x.def)) && x.node._id !== cond.node._id).forEach((x) => { if (acts(x.node.children).length) wrong.push(say(x.node.children)); if (acts(x.node.elseChildren).length) wrong.push(say(x.node.elseChildren)); });
    wrong.push('아무 일도 일어나지 않아요');
    why = '조건이 맞으면 그 블록 안쪽에 넣은 블록들이 위에서부터 실행돼요.';
  } else {
    const hat = nodes.find((x) => isHat(x.def) && acts(x.node.children).length >= 2);
    if (!hat) return null;
    const list = acts(hat.node.children);
    q = ['노란 테두리의 블록이 실행되면 ', '맨 처음', '에 무슨 일이 일어날까요?']; show = bare(hat.node); ask = hat.node._id;
    focus = list[0]._id; answer = text(platformKey, list[0]);
    wrong = [text(platformKey, list[list.length - 1]), ...list.slice(1, -1).map((b) => text(platformKey, b))];
    why = '블록은 위에서 아래로 한 줄씩 차례대로 실행돼요.';
  }
  wrong = [...new Set(wrong)].filter((w) => w && w !== answer).slice(0, 2);
  if (!answer || !wrong.length) return null;
  return { q, show, ask, focus, answer, why, choices: shuffle([{ text: answer, ok: true }, ...wrong.map((w) => ({ text: w, ok: false }))], seed) };
}

// ---------- ② 스스로 고치기 ----------
/** 돌려 보니 다를 때 — 증상을 고르면 스스로 살펴볼 것 세 가지. 조립도에 쓰인 것에 맞춰 고른다. */
export function fixCards(platformKey, tree, hardware = null) {
  const p = profileTree(platformKey, tree);
  const tool = PLATFORMS[platformKey]?.tool || '';
  const kit = hardware?.name || '교구';
  const entry = platformKey.startsWith('entry');
  const cards = [
    { k: 'none', t: '아무 반응이 없어요', checks: [
      entry ? `${kit}가 연결됐나요? 하드웨어 꾸러미에 ${kit} 블록이 보여야 해요.` : `${kit}가 컴퓨터와 연결됐나요? 프로그램을 ${kit}에 내려받았나요?`,
      `${kit}의 전원이 켜져 있고 배터리가 남아 있나요?`,
      '맨 위에 시작 블록이 있고, 나머지 블록이 그 안에 빈틈없이 붙어 있나요? 떨어진 블록은 실행되지 않아요.',
    ] },
    { k: 'diff', t: '움직이긴 하는데 조립도와 달라요', checks: [
      '고르는 칸(왼쪽·오른쪽, 앞·뒤, 색)을 조립도와 한 칸씩 견주어 봐요.',
      '숫자(초, 속도, 거리)를 조립도와 견주어 봐요. 0 하나가 더 붙지 않았나요?',
      '블록의 순서가 조립도와 같나요? 위에서부터 손가락으로 짚으며 읽어 봐요.',
    ] },
  ];
  if (p.sensors || p.cond) cards.push({ k: 'sensor', t: '센서가 반응하지 않아요', checks: [
    '조건 블록이 「계속 반복하기」 안에 있나요? 밖에 있으면 한 번만 살펴보고 끝나요.',
    '크다(>)와 작다(<)의 방향이 조립도와 같나요?',
    '기준이 되는 숫자를 조금 바꿔 봐요. 교실의 밝기나 바닥에 따라 센서 값이 달라져요.',
  ] });
  if (p.ai) cards.push({ k: 'ai', t: '인공지능이 못 알아봐요', checks: [
    '카메라(또는 마이크)를 써도 되는지 묻는 창에서 「허용」을 눌렀나요? 비디오 화면이 보여야 해요.',
    '밝은 곳에서, 화면 가운데에, 한 번에 하나만 보여 줘요. 뒤에 다른 사람이 있으면 헷갈려요.',
    '인식을 시작하는 블록이 반복 블록보다 위에 있나요?',
  ], note: '인공지능은 틀릴 수 있어요. 잘못 알아본 것은 내 잘못이 아니에요. 그래서 "못 알아봤을 때 멈추기"를 넣어 두면 안전해요.' });
  if (p.vars) cards.push({ k: 'var', t: '변수 값이 이상해요', checks: [
    '변수 이름이 조립도와 한 글자도 다르지 않나요? 띄어쓰기도 봐요.',
    '「정하기」와 「더하기」를 바꿔 쓰지 않았나요?',
    '변수를 처음 정하는 블록이 반복 블록 밖(위)에 있나요? 안에 있으면 계속 처음 값으로 돌아가요.',
  ] });
  cards.push({ k: 'stop', t: '멈추지 않아요', checks: [
    `${tool}의 정지 단추를 먼저 눌러요.`,
    '멈추게 하는 블록(정지, 착륙, 끄기)이 조립도의 그 자리에 있나요?',
    '「계속 반복하기」 안에서는 조건이 맞아야만 멈춰요. 그 조건을 다시 읽어 봐요.',
  ] });
  return cards;
}

// ---------- ③ 빈칸 ----------
/** 블록 하나를 가리고 무엇이 들어갈지 고르기. 최대 count 문제. */
export function blankQuizzes(platformKey, tree, count = 3, seed = 1) {
  const nodes = listNodes(platformKey, tree);
  const cand = nodes.filter((x) => (isStack(x.def) && x.parent && !WAIT.test(x.def.id)) || (x.slotOf && x.def.shape === 'boolean'));
  if (cand.length < 2) return [];
  const picks = [];
  const order = shuffle(cand, seed);
  for (const x of order) { if (picks.length >= count) break; if (!picks.some((y) => text(platformKey, y.node) === text(platformKey, x.node))) picks.push(x); }
  picks.sort((a, b) => a.node._id - b.node._id);
  const pool = PLATFORMS[platformKey].blocks;
  return picks.map((x, qi) => {
    const mine = text(platformKey, x.node);
    const same = (d) => (x.slotOf ? d.shape === 'boolean' : isStack(d));
    // 헷갈릴 만한 보기: 같은 조립도의 다른 블록 → 같은 꾸러미의 블록
    const fromTree = nodes.filter((y) => same(y.def) && text(platformKey, y.node) !== mine).map((y) => bare(y.node));
    const fromCat = pool.filter((d) => same(d) && d.cat === x.def.cat && d.id !== x.def.id).map(fresh);
    const seen = new Set([mine]); const wrong = [];
    for (const w of [...shuffle(fromTree, seed + qi), ...shuffle(fromCat, seed + qi + 3)]) { const t = text(platformKey, w); if (seen.has(t)) continue; seen.add(t); wrong.push(w); if (wrong.length >= 2) break; }
    if (!wrong.length) return null;
    const right = bare(x.node);
    const around = x.slotOf ? `「${text(platformKey, x.slotOf)}」의 육각형 칸` : x.index === 0 ? `「${text(platformKey, x.parent)}」 안의 첫 블록` : `「${text(platformKey, x.list[x.index - 1])}」 바로 아래`;
    return {
      tree: withNode(tree, x.node._id, { _hole: true }), full: markTree(tree, { [x.node._id]: 'good' }), id: x.node._id,
      choices: shuffle([{ node: right, ok: true }, ...wrong.map((w) => ({ node: w, ok: false }))], seed + qi * 5),
      hint1: `빈칸은 ${around} 자리예요. 「${catOf(platformKey, x.def)}」 꾸러미의 색을 떠올려 봐요.`,
      answer: mine,
      why: x.slotOf ? '조건 칸에는 "맞다 / 아니다"로 답할 수 있는 판단 블록이 들어가요.' : isAI(x.def) ? '인공지능 블록은 인식을 켜거나, 인식한 결과를 알려 줘요.' : '앞뒤 블록과 이어서 읽으면 이 자리에서 해야 할 일이 보여요.',
    };
  }).filter(Boolean);
}

// ---------- ④ 틀린 블록 찾기 ----------
/** 블록 하나를 슬쩍 바꿔 놓는다(고르는 칸을 다른 값으로, 또는 숫자를 엉뚱하게). 아이가 그 블록을 눌러 찾는다. */
export function bugQuiz(platformKey, tree, seed = 1) {
  const nodes = listNodes(platformKey, tree);
  const cand = [];
  for (const x of nodes) {
    if (isHat(x.def)) continue;
    for (const key of slotKeys(x.def)) {
      const pd = x.def.params?.[key]; const v = x.node.params?.[key];
      if (!pd || (v && typeof v === 'object')) continue;
      if (pd.kind === 'dropdown' && (pd.options || []).length >= 2 && !isAI(x.def)) {
        const cur = v ?? pd.def; const others = pd.options.filter((o) => o[1] !== cur);
        if (others.length) cand.push({ x, key, to: shuffle(others, seed)[0][1], w: 3 });
      } else if ((pd.kind === 'value' || pd.kind === 'number') && typeof v === 'number' && v !== 0) cand.push({ x, key, to: v >= 10 ? Math.round(v / 10) : v * 10, w: 1 });
    }
  }
  if (!cand.length) return null;
  const strong = cand.filter((c) => c.w === 3);
  const pick = shuffle(strong.length ? strong : cand, seed)[0];
  const { x, key, to } = pick;
  const wrongTree = tagKeep(tree, (c) => (c._id === x.node._id ? { ...c, params: { ...c.params, [key]: to } } : c));
  const wrongNode = { ...x.node, params: { ...x.node.params, [key]: to } };
  const top = x.slotOf ? nodes.find((y) => !y.slotOf && contains(y.node, x.node._id))?.node : x.node; // 칸에 끼운 블록이면 그 블록을 품은 문장 블록
  const others = shuffle(nodes.filter((y) => !isHat(y.def) && !y.slotOf && y.node._id !== top?._id), seed + 2).slice(0, 2).map((y) => y.node._id);
  return {
    tree: wrongTree, id: x.node._id, near: top?._id, narrow: [top?._id, ...others].filter(Boolean),
    wrong: text(platformKey, wrongNode), right: text(platformKey, x.node), cat: catOf(platformKey, x.def),
    fixed: markTree(tree, { [x.node._id]: 'good' }),
  };
}
function contains(b, id) {
  if (b._id === id) return true;
  return Object.values(b.params || {}).some((v) => v && typeof v === 'object' && v.type && contains(v, id));
}

// ---------- ⑤ 순서 맞추기 ----------
/** 나란히 붙는 블록 서너 개를 섞어 놓고 차례대로 누르게 한다. */
export function orderQuiz(platformKey, tree, seed = 1) {
  const nodes = listNodes(platformKey, tree);
  let best = null;
  const seen = new Set();
  for (const x of nodes) {
    if (!x.list || !x.parent || seen.has(x.list)) continue; seen.add(x.list); // 맨 위 시작 블록끼리는 순서가 없다
    // 같은 글의 블록이 겹치지 않는 가장 긴 이어진 줄
    for (let from = 0; from < x.list.length; from += 1) {
      const run = []; const t = new Set();
      for (let k = from; k < x.list.length && run.length < 4; k += 1) { const s = text(platformKey, x.list[k]); if (t.has(s)) break; t.add(s); run.push(x.list[k]); if (isC(getBlockDef(platformKey, x.list[k].type))) break; }
      if (run.length >= 3 && (!best || run.length > best.run.length)) best = { run, parent: x.parent };
    }
  }
  if (!best) return null;
  const run = best.run.slice(0, 4);
  let mixed = shuffle(run, seed);
  if (mixed.every((b, i) => b._id === run[i]._id)) mixed = [...run].reverse();
  return { order: run.map((b) => b._id), cards: mixed.map(bare), into: best.parent ? text(platformKey, best.parent) : '', firstCat: catOf(platformKey, getBlockDef(platformKey, run[0].type)), names: run.map((b) => text(platformKey, b)) };
}

export const aiFallback = hasAiFallback;

// ---------- 제출용 한 장: 긴 조립도를 두 단으로 ----------
const rows = (b) => 1 + (b.children ? b.children.reduce((a, c) => a + rows(c), 0) + 1 : 0) + (b.elseChildren?.length ? b.elseChildren.reduce((a, c) => a + rows(c), 0) + 1 : 0);
/**
 * 조립도가 길면 한 화면에 들어오게 둘로 나눈다. 가장 큰 묶음(예: 계속 반복하기) 안에서 절반쯤 되는 자리를 찾아
 * 왼쪽에는 앞부분을, 오른쪽에는 그 묶음 안에 이어지는 블록을 놓는다.
 * 반환: { left, right, into } 또는 null (나눌 필요가 없거나 나눌 자리가 없을 때)
 */
export function splitForSheet(platformKey, blocks, limit = 15) {
  const total = (blocks || []).reduce((a, b) => a + rows(b), 0);
  if (total <= limit || !blocks?.length) return null;
  // 맨 위 시작 블록이 여럿이면 시작 블록 단위로 나눈다
  if (blocks.length > 1) {
    let acc = 0; let k = 0;
    while (k < blocks.length - 1 && acc + rows(blocks[k]) <= total / 2 + 2) { acc += rows(blocks[k]); k += 1; }
    if (k > 0) return { left: blocks.slice(0, k), right: blocks.slice(k), into: '' };
  }
  // 한 줄기로 내려가며 가장 무거운 묶음을 찾는다
  const path = []; let list = blocks; let holder = null;
  for (let guard = 0; guard < 6; guard += 1) {
    const sum = list.reduce((a, b) => a + rows(b), 0);
    const heavy = list.findIndex((b) => b.children?.length > 1 && rows(b) > sum * 0.6);
    if (heavy < 0) break;
    path.push(heavy); holder = list[heavy]; list = holder.children;
  }
  if (!holder) return null;
  const sum = list.reduce((a, b) => a + rows(b), 0); const before = total - sum;
  let acc = 0; let k = 0;
  while (k < list.length - 1 && before + acc + rows(list[k]) <= total / 2 + 2) { acc += rows(list[k]); k += 1; }
  if (k === 0 || k >= list.length) return null;
  const cut = (ls, depth) => ls.map((b, i) => (i !== path[depth] ? b : { ...b, children: depth === path.length - 1 ? b.children.slice(0, k) : cut(b.children, depth + 1) }));
  return { left: cut(blocks, 0), right: list.slice(k), into: text(platformKey, holder) };
}
