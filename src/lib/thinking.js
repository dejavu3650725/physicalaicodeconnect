// ============================================================
// 코드 커넥트 사고 지도 — 조립도에서 "어떤 사고가 쓰였는지"를 가려내 보여 준다.
//
// 피지컬 AI 는 감지하고 → 판단하고 → 움직인다. 그 흐름에 프로그램의 짜임을 더해 네 영역으로 묶었다:
//   감지(주변을 읽는다) · 판단(따져서 정한다) · 짜임(절차를 짠다) · 움직임과 연결(세상에 닿는다)
// 그 안의 열아홉 가지는 조립도의 블록만 보고 가려낼 수 있는 것만 골랐다. 이름은 컴퓨팅 사고력 연구에서 널리 쓰는 용어이고,
// 영역 나눔 · 두 글자 기호 · 뜻 · 아이 말 · 관찰 질문은 이 사이트에서 쓴 것이다.
//
// 참고한 연구: Wing(2006) Computational Thinking · ISTE·CSTA(2011) 컴퓨팅 사고력 조작적 정의 · 한옥영(2026) 《문제 해결의 힘, 컴퓨팅 사고력》.
// 이 지도는 교육적 설계안이다. 타당도 검증을 거치지 않았고, 어느 책의 분류를 옮긴 것도 아니다.
//
// detectThinking 은 AI 를 부르지 않는다. 블록의 모양 · 꾸러미 · 문구만 보고 규칙으로 가려내므로 같은 조립도에는 늘 같은 결과가 나온다.
// 가려내는 것은 "이 조립도에 그 사고가 쓰인 흔적"이다. 학생이 그 사고력을 갖췄다는 판정이 아니다 — 화면 문구도 그렇게 쓴다.
// ============================================================
import { getBlockDef, PLATFORMS } from '../blocks/engine.js';

export const TH_REFS = 'Wing(2006) · ISTE·CSTA(2011) · 한옥영(2026)';
export const TH_NOTE = '코드 커넥트의 교육적 설계안이에요. 타당도 검증 전입니다.';
export const TH_AREAS = [
  { id: 'sense', name: '감지', sub: '주변을 읽는다', color: '#38bdf8' },
  { id: 'judge', name: '판단', sub: '따져서 정한다', color: '#8b7cf6' },
  { id: 'frame', name: '짜임', sub: '절차를 짠다', color: '#a3e635' },
  { id: 'act', name: '움직임과 연결', sub: '세상에 닿는다', color: '#fb923c' },
];
// k 열쇠 · a 영역 · ko 이름 · en 영어 · sym 기호 · mean 뜻 · see 조립도에서 이것이 보이면 · kid 아이 말 · ask 교사가 물어볼 질문
export const THINKING = [
  { k: 'collect', a: 'sense', ko: '자료 수집', en: 'Data collection', sym: 'Dc', mean: '센서로 주변의 값을 읽어 온다.', see: '센서 값 블록', kid: '센서로 주변의 값을 읽어 왔어요', ask: '어떤 센서가 무엇을 읽고 있나요? 값은 언제 커지나요?' },
  { k: 'analyze', a: 'sense', ko: '자료 분석', en: 'Data analysis', sym: 'Da', mean: '읽은 값을 기준과 견주어 뜻을 찾는다.', see: '> < = 로 견주는 블록', kid: '읽은 값을 기준과 견주어 봤어요', ask: '기준값을 왜 그 숫자로 정했나요? 더 크게 하면 어떻게 되나요?' },
  { k: 'present', a: 'sense', ko: '자료 표현', en: 'Data representation', sym: 'Dr', mean: '결과를 빛 · 소리 · 화면으로 알아보게 나타낸다.', see: 'LED · 소리 · 화면 출력 블록', kid: '결과를 빛·소리·화면으로 알렸어요', ask: '교구가 지금 상태를 무엇으로 알려 주나요?' },
  { k: 'interact', a: 'sense', ko: '상호작용', en: 'Interaction', sym: 'Ia', mean: '사람의 신호를 받아 교구가 반응하게 한다.', see: '키 · 버튼 · 음성 · 손 모양을 기다리는 블록', kid: '내 신호에 교구가 반응하게 했어요', ask: '교구는 어떤 신호를 기다리고 있나요?' },
  { k: 'cond', a: 'judge', ko: '조건 분기', en: 'Conditionals', sym: 'Cn', mean: '경우를 나눠 경우마다 다르게 정한다.', see: '만일 ~(이)라면 / 아니면 블록', kid: '경우에 따라 다르게 움직이게 했어요', ask: '조건이 참일 때와 거짓일 때 무엇이 달라지나요?' },
  { k: 'logic', a: 'judge', ko: '논리', en: 'Logic', sym: 'Lg', mean: '조건 여럿을 그리고 · 또는 · 아니다로 엮어 따진다.', see: '그리고 · 또는 · 아니다 블록', kid: '조건 둘을 엮어서 따져 봤어요', ask: '두 조건이 모두 참이어야 하나요, 하나만 참이면 되나요?' },
  { k: 'infer', a: 'judge', ko: '추론', en: 'Inference', sym: 'If', mean: '인공지능이 알아본 결과를 근거로 판단한다.', see: '인식 · 분류 결과를 묻는 인공지능 블록', kid: '인공지능이 알아본 결과로 판단했어요', ask: '인공지능이 틀리게 알아보면 어떤 일이 생기나요?' },
  { k: 'prob', a: 'judge', ko: '확률', en: 'Probability', sym: 'Pb', mean: '확실하지 않은 일을 가능성으로 다룬다.', see: '무작위 수 · 신뢰도 블록', kid: '확실하지 않은 일을 가능성으로 다뤘어요', ask: '확실하지 않을 때는 어떻게 하도록 했나요?' },
  { k: 'calc', a: 'judge', ko: '계산', en: 'Calculation', sym: 'Cl', mean: '식을 세워 필요한 값을 구한다.', see: '더하기 · 빼기 · 곱하기 · 나누기 블록', kid: '식으로 값을 계산했어요', ask: '이 계산은 무엇을 구하는 식인가요?' },
  { k: 'seq', a: 'frame', ko: '순차', en: 'Sequence', sym: 'Sq', mean: '할 일을 순서대로 한 줄씩 놓는다.', see: '위에서 아래로 이어 붙인 블록', kid: '순서대로 한 줄씩 명령했어요', ask: '가장 먼저 실행되는 블록과 마지막 블록은 무엇인가요?' },
  { k: 'loop', a: 'frame', ko: '반복', en: 'Loops', sym: 'Lp', mean: '되풀이되는 일을 찾아 반복으로 묶는다.', see: '계속 반복 · n번 반복 블록', kid: '되풀이되는 일을 반복으로 묶었어요', ask: '되풀이되는 부분은 어디인가요? 반복이 없다면 블록이 몇 개 필요할까요?' },
  { k: 'nest', a: 'frame', ko: '계층', en: 'Nesting', sym: 'Ns', mean: '블록 안에 블록을 넣어 층층이 짠다.', see: '반복 안의 조건, 조건 안의 조건', kid: '블록 안에 블록을 넣어 층을 쌓았어요', ask: '가장 안쪽 블록은 언제 실행되나요?' },
  { k: 'decomp', a: 'frame', ko: '분해', en: 'Decomposition', sym: 'De', mean: '큰 일을 따로 만들 수 있는 조각으로 나눈다.', see: '시작 블록이 여러 개인 조립도', kid: '큰 일을 따로따로 나눠 만들었어요', ask: '이 프로그램은 몇 가지 일로 나뉘나요? 하나만 따로 시험해 볼 수 있나요?' },
  { k: 'parallel', a: 'frame', ko: '병렬', en: 'Parallelism', sym: 'Pl', mean: '여러 일이 동시에 돌아가게 한다.', see: '동시에 도는 시작 블록 둘 이상', kid: '두 가지 일이 동시에 돌아가게 했어요', ask: '동시에 실행되는 것은 무엇과 무엇인가요?' },
  { k: 'abstract', a: 'frame', ko: '추상화', en: 'Abstraction', sym: 'Ab', mean: '값에 이름을 붙여 변수로 다룬다.', see: '변수 블록', kid: '숫자에 이름을 붙여 변수로 다뤘어요', ask: '이 값에 왜 그 이름을 붙였나요? 숫자를 바꾸려면 어디를 고치면 되나요?' },
  { k: 'algo', a: 'frame', ko: '알고리즘', en: 'Algorithm', sym: 'Al', mean: '문제를 푸는 절차를 처음부터 끝까지 짠다.', see: '조립도 전체', kid: '할 일을 순서 있는 절차로 짰어요', ask: '블록 순서를 바꾸면 결과가 어떻게 달라지나요?' },
  { k: 'space', a: 'act', ko: '공간지각', en: 'Spatial reasoning', sym: 'Sp', mean: '교구가 갈 길 · 방향 · 거리를 머릿속에 그린다.', see: '이동 · 회전 블록', kid: '교구가 갈 길과 방향을 그려 봤어요', ask: '교구가 움직일 길을 손으로 그려 볼 수 있나요?' },
  { k: 'adapt', a: 'act', ko: '적응', en: 'Adaptation', sym: 'Ad', mean: '상황이 바뀌면 동작도 바뀌게 한다.', see: '반복 안에서 센서 값에 따라 달라지는 동작', kid: '상황이 바뀌면 동작도 바뀌게 했어요', ask: '주변 상황이 바뀌면 교구는 어떻게 달라지나요?' },
  { k: 'integrate', a: 'act', ko: '통합', en: 'Integration', sym: 'Ig', mean: '인공지능과 교구를 하나의 프로그램으로 잇는다.', see: '인공지능 블록과 교구 블록이 함께 있는 조립도', kid: '인공지능과 교구를 하나로 이었어요', ask: '인공지능이 맡은 일과 교구가 맡은 일은 각각 무엇인가요?' },
];
export const thOf = (k) => THINKING.find((x) => x.k === k);
export const thArea = (k) => TH_AREAS.find((a) => a.id === thOf(k)?.a);
export const thColor = (k) => thArea(k)?.color || '#64748b';

// ── 조립도 읽기 ──────────────────────────────────────────────
const cap = (platformKey, b) => {
  const def = getBlockDef(platformKey, b.type);
  if (!def) return '';
  return def.tpl.replace(/%([A-Z_0-9]+)/g, (_, key) => {
    const pdef = def.params?.[key]; const v = b.params?.[key];
    if (!pdef) return '';
    if (pdef.kind === 'dropdown') return (pdef.options?.find((o) => o[1] === v) || [v ?? pdef.def])[0];
    if (v && typeof v === 'object') return '○';
    if (pdef.kind === 'boolean') return '◇';
    return String(v ?? pdef.def ?? '');
  }).replace(/▼/g, '').replace(/\s+/g, ' ').trim();
};
const has = (s, re) => re.test(String(s || ''));
const LOOP = /반복|무한|계속|forever|repeat|while|loop/i;
const IF = /만일|만약|\bif\b/i;
const OUT = /LED|라이트|불빛|소리|연주|음|비프|버저|말하기|출력|표시|보이기|아이콘|문자열|숫자 출력|읽어주기|매트릭스|화면/;
const MOVE = /이동|움직|돌기|회전|바퀴|전진|후진|방향|이륙|착륙|상승|하강|조향|모터|따라가기|말판|호버/;
const SENSOR_CAT = new Set(['hardware', 'input', 'sensors', 'pins']);
const OUT_CAT = new Set(['looks', 'sound', 'led', 'light', 'music']);
const MOVE_CAT = new Set(['moving', 'movement', 'motors']);
const CALC_CAT = new Set(['calc', 'math', 'operators']);

/**
 * 조립도 → 쓰인 사고. [{ k, why }] — why 는 그 사고가 보이는 블록의 이름(근거).
 * 두드러진 것부터 놓는다: 그 조립도를 다른 조립도와 갈라 주는 요소(추론·확률·통합…)가 앞, 어느 조립도에나 있는 것(선형·알고리즘)이 뒤.
 */
export function detectThinking(platformKey, blocks) {
  if (!PLATFORMS[platformKey]) return [];
  const found = new Map(); // 열쇠 → 근거
  const add = (k, why) => { if (!found.has(k)) found.set(k, why); };
  const hats = (blocks || []).filter((b) => getBlockDef(platformKey, b.type)?.shape === 'hat');
  let count = 0; let maxRun = 0; let hasAi = false; let hasKit = false;

  const walk = (list, depth, inLoop) => {
    let run = 0;
    (list || []).forEach((b) => {
      const def = getBlockDef(platformKey, b.type);
      if (!def) return;
      count += 1;
      const text = cap(platformKey, b);
      const name = `「${text.length > 22 ? `${text.slice(0, 21)}…` : text}」`;
      const isLoop = (def.shape === 'c') && (has(def.id, LOOP) || has(def.tpl, LOOP)) && !has(def.tpl, IF);
      const isIf = def.shape === 'c_else' || ((def.shape === 'c') && (has(def.id, IF) || has(def.tpl, IF)));
      if (def.shape === 'stack') { run += 1; maxRun = Math.max(maxRun, run); } else run = 0;
      if (def.cat === 'ai') hasAi = true;
      if (def.cat === 'hardware' || MOVE_CAT.has(def.cat) || def.cat === 'light' || def.cat === 'pins') hasKit = true;
      if (isLoop) add('loop', name);
      if (isIf) { add('cond', name); if (inLoop && slotHas(b, (d) => SENSOR_CAT.has(d.cat) && d.shape !== 'stack')) add('adapt', name); }
      if ((isLoop || isIf) && depth >= 2) add('nest', name);
      if (def.shape === 'stack' || def.shape === 'hat') {
        if (OUT_CAT.has(def.cat) || (def.cat !== 'ai' && has(def.tpl, OUT) && !has(def.tpl, MOVE))) add('present', name);
        if (MOVE_CAT.has(def.cat) || (def.cat === 'hardware' && has(def.tpl, MOVE))) add('space', name);
      }
      if (def.shape === 'hat' && (has(def.tpl, /키|버튼|클릭|눌|흔들|기울|제스처|소리|수신|신호/) && !has(def.tpl, /시작하기 버튼|프로그램이 시작|시작하면/))) add('interact', name);
      slots(b, depth);
      const nextLoop = inLoop || isLoop;
      if (b.children) walk(b.children, depth + (isLoop || isIf ? 1 : 0), nextLoop);
      if (b.elseChildren) walk(b.elseChildren, depth + 1, nextLoop);
    });
  };
  /** 칸에 끼운 블록 가운데 조건에 맞는 것이 있는가 */
  const slotHas = (b, test) => Object.values(b.params || {}).some((v) => {
    if (!v || typeof v !== 'object') return false;
    const d = getBlockDef(platformKey, v.type);
    return (d && test(d)) || slotHas(v, test);
  });
  const slots = (b) => {
    const def = getBlockDef(platformKey, b.type);
    for (const [key, pdef] of Object.entries(def?.params || {})) {
      const v = b.params?.[key];
      if (pdef.kind === 'variable') add('abstract', `「${String(v ?? pdef.def)}」 변수`);
      if (!v || typeof v !== 'object') continue;
      const d = getBlockDef(platformKey, v.type);
      if (!d) continue;
      count += 1;
      const text = cap(platformKey, v); const name = `「${text.length > 22 ? `${text.slice(0, 21)}…` : text}」`;
      if (d.cat === 'ai') hasAi = true;
      if (SENSOR_CAT.has(d.cat) && d.shape !== 'stack') { add('collect', name); hasKit = true; }
      if (d.shape === 'boolean' && d.params?.OP && has(JSON.stringify(d.params.OP.options || []), /[<>=≥≤≠]/)) add('analyze', name);
      if (d.shape === 'boolean' && (has(d.id, /and_or|boolean_not|_and|_or|_not/) || has(d.tpl, /그리고|또는|아니다|\band\b|\bor\b|\bnot\b/i))) add('logic', name);
      if (CALC_CAT.has(d.cat) && d.shape === 'value' && !has(d.id, /rand|timer/) && !has(d.tpl, /무작위|랜덤|초시계/) && d.params && Object.keys(d.params).length >= 2) add('calc', name);
      if (has(d.id, /rand/) || has(d.tpl, /무작위|랜덤|신뢰도/)) add('prob', name);
      if (d.cat === 'ai' && (has(d.tpl, /인식|분류|결과|모양|감정|음성/))) { add('infer', name); if (has(d.tpl, /손|음성|얼굴|사람/)) add('interact', name); }
      if (has(d.tpl, /키가 눌|버튼.*눌/)) add('interact', name);
      slots(v);
    }
  };
  walk(blocks, 0, false);
  if (hats.length >= 2) { add('parallel', `시작 블록 ${hats.length}개`); add('decomp', `시작 블록 ${hats.length}개로 나눔`); }
  if (hasAi && hasKit) add('integrate', '인공지능 블록 + 교구 블록');
  if (maxRun >= 3) add('seq', `이어 붙인 블록 ${maxRun}개`);
  if (count >= 4) add('algo', `블록 ${count}개의 절차`);

  const ORDER = ['infer', 'prob', 'integrate', 'interact', 'adapt', 'cond', 'loop', 'collect', 'analyze', 'abstract', 'logic', 'nest', 'parallel', 'decomp', 'calc', 'space', 'present', 'seq', 'algo'];
  return ORDER.filter((k) => found.has(k)).map((k) => ({ k, why: found.get(k) }));
}
