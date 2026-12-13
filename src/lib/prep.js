// ============================================================
// 조립 전에 준비할 것 — 꾸러미에 처음부터 있지 않은 블록을 '만드는' 걸음.
//
// 변수 블록·인공지능 블록·교구(하드웨어) 블록은 꾸러미를 열어도 처음에는 보이지 않는다.
// 변수는 이름을 지어 만들어야 하고, 인공지능 블록은 불러와야 하고, 교구 블록은 교구를 연결해야 나타난다.
// 조립도만 보여 주면 아이들은 "그 블록이 없어요"에서 멈춘다. 그래서 조립도에서 필요한 준비를 뽑아
// 따라 조립의 맨 앞과 조립도 위에 놓는다.
//
// 단추 이름은 각 도구의 실제 화면 표기를 따른다 (엔트리 사용자 가이드 docs.playentry.org 기준).
// 화면 그림은 싣지 않는다 — 어디를 누르는지만 글과 직접 그린 그림으로 알려 준다.
// ============================================================
import { getBlockDef, PLATFORMS } from '../blocks/engine.js';

const uniq = (list) => [...new Set(list.filter(Boolean))];

/** 조립도를 훑어 모든 블록(칸에 끼운 블록 포함)을 차례로 넘긴다 */
function eachBlock(platformKey, blocks, fn) {
  const visit = (b) => {
    if (!b || typeof b !== 'object') return;
    const def = getBlockDef(platformKey, b.type);
    if (!def) return;
    fn(b, def);
    Object.values(b.params || {}).forEach((v) => { if (v && typeof v === 'object') visit(v); });
    (b.children || []).forEach(visit);
    (b.elseChildren || []).forEach(visit);
  };
  (blocks || []).forEach(visit);
}

/** 엔트리 '인공지능 블록 불러오기'에서 골라야 하는 묶음 */
function entryAiPick(b, def) {
  const id = def.id;
  if (id.startsWith('ai_model_')) return null; // 모델 학습은 따로
  if (id === 'ai_speech_recognize' || id === 'ai_speech_text') return '음성 인식';
  if (id === 'ai_tts' || id === 'ai_tts_wait') return '읽어주기';
  if (id.startsWith('ai_hand_')) return '손 인식';
  if (id.startsWith('ai_face_')) return '얼굴 인식';
  const model = def.params?.MODEL;
  if (model?.kind === 'dropdown') {
    const label = { pose: '사람', face: '얼굴', hand: '손', object: '사물' }[b.params?.MODEL ?? model.def] || '손';
    return `${label} 인식`;
  }
  return null; // 비디오 화면 보이기 같은 블록은 어느 인식 묶음에나 들어 있다
}
export const ENTRY_AI_ALL = ['번역', '읽어주기', '음성 인식', '사람 인식', '얼굴 인식', '사물 인식', '손 인식'];

/**
 * 조립도 → 준비 걸음 목록.
 * 각 걸음: { kind, catKey, cat, color, title, where, press, write, names, picks, sample, note }
 *   where  어느 꾸러미를 여는가
 *   press  무엇을 누르는가 (실제 단추 이름)
 *   write  그다음 무엇을 하는가 (한 줄)
 *   names  만들 이름들 (변수 이름, 모델의 분류 이름)
 *   picks  고를 것들 (인공지능 블록 묶음)
 *   sample 준비가 끝나면 꾸러미에 생기는 블록 (조립도에서 뽑은 실제 블록)
 */
export function prepSteps(platformKey, blocks, hardware = null) {
  const plat = PLATFORMS[platformKey];
  if (!plat) return [];
  const colors = plat.colors || {};
  const theme = plat.theme;
  const vars = []; const varBlocks = [];
  const aiPicks = []; const aiBlocks = [];
  const modelNames = []; const classNames = []; const modelBlocks = [];
  const hwBlocks = [];
  const shell = (b) => ({ type: b.type, params: Object.fromEntries(Object.entries(b.params || {}).map(([k, v]) => [k, v && typeof v === 'object' ? undefined : v])) });
  // 같은 블록은 한 번만 (값만 다른 것은 같은 블록이다). 세 개까지만 보여 준다.
  const push = (list, b) => { if (!list.some((x) => x.type === b.type) && list.length < 3) list.push(shell(b)); };

  eachBlock(platformKey, blocks, (b, def) => {
    for (const [key, pdef] of Object.entries(def.params || {})) {
      if (pdef.kind === 'variable') { vars.push(String(b.params?.[key] ?? pdef.def)); push(varBlocks, b); }
    }
    if (def.cat === 'ai') {
      if (theme === 'entry' && def.id.startsWith('ai_model_')) { push(modelBlocks, b); if (b.params?.CLS) classNames.push(String(b.params.CLS)); }
      else if (theme === 'entry') { aiPicks.push(entryAiPick(b, def)); push(aiBlocks, b); }
      else { push(aiBlocks, b); if (b.params?.MODEL) modelNames.push(String(b.params.MODEL)); if (b.params?.CLS) classNames.push(String(b.params.CLS)); }
    }
    if (def.cat === 'hardware') push(hwBlocks, b);
  });

  const out = [];
  const cat = (key) => ({ catKey: key, cat: colors[key]?.label || '', color: colors[key]?.fill || '#64748b' });

  // ── 엔트리: 교구 블록은 교구를 연결해야 꾸러미에 나타난다
  if (theme === 'entry' && hwBlocks.length) {
    out.push({
      kind: 'connect', ...cat('hardware'), title: `${hardware?.short || '교구'} 연결하기`,
      where: '하드웨어', press: '연결 프로그램 열기',
      write: `연결 프로그램에서 ${hardware?.short || '교구'}를 골라요. "연결 성공"이 뜨면 돼요`,
      names: [], picks: [], sample: hwBlocks,
      note: '교구를 연결해야 하드웨어 꾸러미에 블록이 나타나요. 처음이면 연결 튜토리얼을 먼저 봐요.',
    });
  }

  // ── 변수: 이름을 지어 만들어야 자료(변수) 블록이 생긴다
  const names = uniq(vars);
  if (names.length) {
    const key = theme === 'entry' ? 'variable' : 'variables';
    out.push({
      kind: 'variable', ...cat(key), title: `변수 ${names.length}개 만들기`,
      where: colors[key]?.label || '변수',
      press: theme === 'makecode' ? '변수 만들기...' : '변수 만들기',
      write: theme === 'entry' ? '변수 이름을 쓰고 추가해요' : '변수 이름을 쓰고 확인을 눌러요',
      names, picks: [], sample: varBlocks,
      note: theme === 'entry'
        ? '변수를 만들기 전에는 자료 꾸러미가 비어 있어요. 이름은 조립도와 똑같이 써요.'
        : '이름은 조립도와 똑같이 써요. 만들고 나면 변수 꾸러미에 그 이름의 블록이 생겨요.',
    });
  }

  // ── 엔트리 인공지능 블록: 불러와야 꾸러미에 생긴다
  const picks = uniq(aiPicks);
  if (theme === 'entry' && aiBlocks.length) {
    out.push({
      kind: 'ai', ...cat('ai'), title: '인공지능 블록 불러오기',
      where: '인공지능', press: '인공지능 블록 불러오기',
      write: picks.length ? `${picks.map((p) => `「${p}」`).join(', ')}을 골라 불러와요` : '쓸 인공지능 블록을 골라 불러와요',
      names: [], picks, sample: aiBlocks,
      note: '카메라나 마이크를 쓰는 블록이에요. 브라우저가 물으면 카메라·마이크 사용을 허용해요.',
    });
  }

  // ── 엔트리 모델 학습: 직접 학습시킨 모델이 있어야 분류 블록이 생긴다
  if (theme === 'entry' && modelBlocks.length) {
    const cls = uniq(classNames);
    out.push({
      kind: 'model', ...cat('ai'), title: '인공지능 모델 학습하기',
      where: '인공지능', press: '인공지능 모델 학습하기',
      write: cls.length ? `분류할 이름 ${cls.map((c) => `「${c}」`).join(', ')}을 만들고, 자료를 넣어 학습시킨 뒤 적용해요` : '분류할 이름을 만들고, 자료를 넣어 학습시킨 뒤 적용해요',
      names: cls, picks: [], sample: modelBlocks,
      note: '분류 이름은 조립도에 적힌 것과 똑같이 써요. 이름마다 자료를 여러 장 넣을수록 잘 맞혀요.',
    });
  }

  // ── 스파이크: AI 블록은 확장으로 더한다
  if (theme === 'spike' && aiBlocks.length) {
    const models = uniq(modelNames); const cls = uniq(classNames);
    out.push({
      kind: 'ext', ...cat('ai'), title: 'AI 확장 블록 더하기',
      where: '확장', press: colors.ai?.label || 'AI 확장',
      write: models.length ? `「${models.join('」, 「')}」 모델을 연결해요${cls.length ? ` (분류 이름: ${cls.join(', ')})` : ''}` : 'AI 확장을 더하고 모델을 연결해요',
      names: uniq([...models, ...cls]), picks: [], sample: aiBlocks,
      note: 'PC 카메라로 학습시킨 모델을 스파이크 앱에 연결해야 이 블록을 쓸 수 있어요. 연결 방법은 연결 튜토리얼에 있어요.',
    });
  }
  return out;
}

/** 준비 걸음을 한 줄로 (조립도 위 띠 · 인쇄물용) */
export function prepLine(step) {
  if (step.kind === 'variable') return `${step.names.join(', ')}`;
  if (step.kind === 'ai') return step.picks.join(', ');
  if (step.kind === 'model' || step.kind === 'ext') return step.names.join(', ');
  return '';
}
