// ============================================================
// 가상 주행 — 햄스터 조립도를 화면의 바닥 위에서 실제로 돌려 본다.
//
// 블록의 동작은 지어내지 않고 엔트리 공개 소스(entrylabs/entryjs · block_robomation.js)의 햄스터 구현을 따른다:
//   앞으로/뒤로 ○초 이동하기   → 두 바퀴를 +30 / -30 으로 ○초, 끝나면 0
//   왼쪽/오른쪽으로 ○초 돌기   → 바퀴 (-30, +30) / (+30, -30) 으로 ○초, 끝나면 0
//   바퀴 ○ ○ (으)로 정하기      → 다른 블록이 바꿀 때까지 그대로 굴러간다
//   정지하기                    → 두 바퀴 0
//   LED 색                      → 1 파랑 · 2 초록 · 3 하늘색 · 4 빨강 · 5 보라 · 6 노랑 · 7 하양
//   삐 소리내기                 → 440Hz 를 0.1초, 블록은 0.2초 뒤에 끝난다
//   ○ 박자 연주하기 / 쉬기      → 박자 × 60 ÷ 연주 속도(BPM, 처음 값 60) 초
//   손 찾음?                    → 왼쪽 또는 오른쪽 근접 센서 값이 40 보다 크다
//   계속 반복하기               → 한 바퀴 돌 때마다 화면 한 장(1/60초)을 쉰다
//
// 어림값인 것 (공개된 원본에서 숫자를 찾지 못했다 — 화면에도 "실제와 다를 수 있어요"라고 적는다):
//   바퀴 값 1 이 내는 빠르기(K) · 바퀴 사이 간격(BASE) · 근접 센서 값과 거리의 관계 · 바닥 센서 값
// ============================================================
import { getBlockDef } from '../blocks/engine.js';

export const HAM = {
  W: 3.5, L: 4.0, // 몸 크기 cm (제조사 제원: 폭 35mm · 깊이 40mm)
  BASE: 3.0, // 바퀴 사이 간격 cm (어림값)
  K: 0.15, // 바퀴 값 1 → cm/s (어림값: 30 이면 초속 4.5cm)
  R: 2.3, // 부딪힘을 볼 때 쓰는 반지름 cm
  RANGE: 30, // 근접 센서가 보는 거리 cm (어림값)
};
export const ARENA = { w: 48, h: 30 }; // 바닥 크기 cm (책상 한쪽쯤)
export const LED = { 0: null, 1: '#2563eb', 2: '#22c55e', 3: '#38bdf8', 4: '#ef4444', 5: '#a855f7', 6: '#facc15', 7: '#ffffff' };
const DT = 1 / 60;
const num = (v) => { const n = typeof v === 'number' ? v : parseFloat(v); return Number.isFinite(n) ? n : 0; };

/** 근접 센서 값(0~255, 가까울수록 크다) — 거리 cm 에서 어림 */
export const proxOf = (d) => (d >= HAM.RANGE ? 8 : Math.max(8, Math.min(255, Math.round(170 / (d + 0.25)))));

// 이 조립도가 무엇을 쓰는가 (바닥·장애물·단추를 고를 때 본다)
export function simNeeds(platformKey, tree) {
  const n = { prox: false, floor: false, ai: false, gestures: [], keys: [], classes: [], vars: [], skipped: [], hats: 0 };
  const add = (list, v) => { if (v !== undefined && v !== '' && !list.includes(v)) list.push(v); };
  const visit = (b) => {
    if (!b || typeof b !== 'object' || !b.type) return;
    const d = getBlockDef(platformKey, b.type); const p = b.params || {};
    if (b.type === 'hamster_value' && /Proximity/.test(p.V)) n.prox = true;
    if (b.type === 'hamster_hand_found') n.prox = true;
    if (b.type === 'hamster_value' && /Floor/.test(p.V)) n.floor = true;
    if (d?.cat === 'ai') n.ai = true;
    if (b.type === 'ai_hand_gesture') add(n.gestures, p.G);
    if (b.type === 'ai_model_result_is' || b.type === 'ai_model_confidence') add(n.classes, String(p.CLS ?? ''));
    if (b.type === 'when_some_key_pressed' || b.type === 'is_press_some_key') add(n.keys, p.KEY);
    if (['set_variable', 'change_variable', 'get_variable'].includes(b.type)) add(n.vars, String(p.VAR ?? ''));
    if (d && !SUPPORTED.has(b.type)) add(n.skipped, b.type);
    Object.values(p).forEach(visit); (b.children || []).forEach(visit); (b.elseChildren || []).forEach(visit);
  };
  (tree || []).forEach((b) => { n.hats += 1; visit(b); });
  return n;
}

const CONTROL = new Set(['repeat_basic', 'repeat_inf', 'repeat_while_true', '_if', 'if_else', 'stop_repeat']);
const SUPPORTED = new Set([
  'when_run_button_click', 'when_some_key_pressed', 'wait_second', 'repeat_basic', 'repeat_inf', 'repeat_while_true', 'stop_repeat', '_if', 'if_else', 'wait_until_true', 'stop_object',
  'boolean_basic_operator', 'boolean_and_or', 'boolean_not', 'is_press_some_key', 'True', 'calc_basic', 'calc_rand', 'quotient_and_mod', 'get_project_timer_value', 'choose_project_timer_action',
  'set_variable', 'change_variable', 'get_variable', 'show_variable', 'dialog_time', 'dialog',
  'hamster_hand_found', 'hamster_value', 'hamster_move_forward_for_secs', 'hamster_move_backward_for_secs', 'hamster_turn_for_secs',
  'hamster_change_both_wheels_by', 'hamster_set_both_wheels_to', 'hamster_change_wheel_by', 'hamster_set_wheel_to', 'hamster_stop',
  'hamster_set_led_to', 'hamster_clear_led', 'hamster_beep', 'hamster_set_buzzer_to', 'hamster_change_buzzer_by', 'hamster_clear_buzzer',
  'hamster_play_note', 'hamster_play_note_for', 'hamster_rest_for', 'hamster_set_tempo_to', 'hamster_change_tempo_by',
  'ai_video_toggle', 'ai_video_transparency', 'ai_recognition_toggle', 'ai_recognition_show', 'ai_is_recognized', 'ai_recognized_count', 'ai_hand_gesture', 'ai_hand_side',
  'ai_tts', 'ai_tts_wait', 'ai_model_classify_video', 'ai_model_classify', 'ai_model_result_is', 'ai_model_result', 'ai_model_confidence',
]);

// ---------- 바닥 ----------
/** 검은 선(둥근 네모 길)까지의 거리 cm */
function lineDist(track, x, y) {
  if (!track) return 99;
  const qx = Math.abs(x - track.cx) - track.rx; const qy = Math.abs(y - track.cy) - track.ry;
  return Math.abs(Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - track.r);
}
/** 광선이 네모에 닿는 거리 (닿지 않으면 Infinity) */
function rayBox(ox, oy, dx, dy, b) {
  let t0 = 0; let t1 = Infinity;
  for (const [o, d, lo, hi] of [[ox, dx, b.x, b.x + b.w], [oy, dy, b.y, b.y + b.h]]) {
    if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) return Infinity; continue; }
    let a = (lo - o) / d; let c = (hi - o) / d; if (a > c) [a, c] = [c, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1) return Infinity;
  }
  return t0;
}
function rayWalls(ox, oy, dx, dy) {
  let t = Infinity;
  if (dx > 1e-9) t = Math.min(t, (ARENA.w - ox) / dx); if (dx < -1e-9) t = Math.min(t, -ox / dx);
  if (dy > 1e-9) t = Math.min(t, (ARENA.h - oy) / dy); if (dy < -1e-9) t = Math.min(t, -oy / dy);
  return t;
}

/**
 * 가상 주행 한 판.
 * tree: 번호표(_id)가 붙은 조립도. world: { obstacles:[{x,y,w,h}], track|null }. 화면이 바꿀 수 있는 것은 sim.input 과 world.obstacles.
 */
export function createSim(platformKey, tree, world) {
  const s = {
    t: 0, x: 8, y: ARENA.h / 2, th: 0, L: 0, R: 0, ledL: 0, ledR: 0, buzz: 0, say: '', sayUntil: Infinity, think: false,
    vars: {}, tempo: 60, timer0: 0, cam: false, rec: {}, blocked: false, done: false, stopped: false,
    cur: [], trail: [[8, ARENA.h / 2]], dist: 0, beeps: 0,
  };
  const input = { gesture: 'none', keys: new Set(), cls: '' };
  let wheelId = 0; let noteId = 0;
  if (world.track) { s.x = world.track.cx; s.y = world.track.cy + world.track.ry + world.track.r; s.trail = [[s.x, s.y]]; }

  // ---- 센서 ----
  const dir = () => [Math.cos(s.th), -Math.sin(s.th)];
  const prox = (side) => {
    const [dx, dy] = dir(); const k = side === 'L' ? 1 : -1; // 왼쪽 눈은 나아가는 방향의 왼쪽
    const ox = s.x + dx * (HAM.L / 2) + dy * k * 0.9; const oy = s.y + dy * (HAM.L / 2) - dx * k * 0.9;
    let d = rayWalls(ox, oy, dx, dy);
    for (const b of world.obstacles) d = Math.min(d, rayBox(ox, oy, dx, dy, b));
    return { d, v: proxOf(d), ox, oy };
  };
  const floor = (side) => {
    const [dx, dy] = dir(); const k = side === 'L' ? 1 : -1;
    const px = s.x + dx * 1.4 + dy * k * 0.8; const py = s.y + dy * 1.4 - dx * k * 0.8;
    return lineDist(world.track, px, py) < 0.9 ? 8 : 92; // 검은 선 위는 낮고 흰 바닥은 높다 (0~100, 어림값)
  };
  const sensor = (key) => ({ leftProximity: () => prox('L').v, rightProximity: () => prox('R').v, leftFloor: () => floor('L'), rightFloor: () => floor('R'), light: () => 60, temperature: () => 24, accelerationX: () => 0, accelerationY: () => 0, accelerationZ: () => 16384, signalStrength: () => -50, inputA: () => 0, inputB: () => 0 }[key] || (() => 0))();

  // ---- 값 ----
  const val = (v) => {
    if (v && typeof v === 'object' && v.type) return ev(v);
    return v;
  };
  const cmp = { EQUAL: (a, b) => (num(a) === num(b) && String(a) !== '' ? true : String(a) === String(b)), NOT_EQUAL: (a, b) => !cmp.EQUAL(a, b), GREATER: (a, b) => num(a) > num(b), LESS: (a, b) => num(a) < num(b), GREATER_OR_EQUAL: (a, b) => num(a) >= num(b), LESS_OR_EQUAL: (a, b) => num(a) <= num(b) };
  function ev(b) {
    const p = b.params || {};
    switch (b.type) {
      case 'boolean_basic_operator': return (cmp[p.OP] || cmp.EQUAL)(val(p.A), val(p.B));
      case 'boolean_and_or': return p.OP === 'OR' ? !!val(p.A) || !!val(p.B) : !!val(p.A) && !!val(p.B);
      case 'boolean_not': return !val(p.A);
      case 'True': return true;
      case 'is_press_some_key': return input.keys.has(p.KEY);
      case 'calc_basic': { const a = num(val(p.A)); const c = num(val(p.B)); return p.OP === 'MINUS' ? a - c : p.OP === 'MULTI' ? a * c : p.OP === 'DIVIDE' ? (c ? a / c : 0) : a + c; }
      case 'calc_rand': { const a = num(val(p.A)); const c = num(val(p.B)); const lo = Math.min(a, c); const hi = Math.max(a, c); return Math.floor(lo + Math.random() * (hi - lo + 1)); }
      case 'quotient_and_mod': { const a = num(val(p.A)); const c = num(val(p.B)); return !c ? 0 : p.OP === 'MOD' ? a % c : Math.floor(a / c); }
      case 'get_project_timer_value': return Math.round((s.t - s.timer0) * 10) / 10;
      case 'get_variable': return s.vars[p.VAR] ?? 0;
      case 'hamster_value': return sensor(p.V);
      case 'hamster_hand_found': return prox('L').v > 40 || prox('R').v > 40;
      case 'ai_is_recognized': return (p.MODEL ?? 'hand') === 'hand' ? input.gesture !== 'none' : false;
      case 'ai_recognized_count': return (p.MODEL ?? 'hand') === 'hand' && input.gesture !== 'none' ? 1 : 0;
      case 'ai_hand_gesture': return String(p.N ?? '1') === '1' && input.gesture === p.G;
      case 'ai_hand_side': return String(p.N ?? '1') === '1' && input.gesture !== 'none' && p.SIDE === 'right';
      case 'ai_model_result_is': return input.cls !== '' && String(p.CLS) === input.cls;
      case 'ai_model_result': return input.cls;
      case 'ai_model_confidence': return input.cls !== '' && String(p.CLS) === input.cls ? 0.9 : 0.05;
      default: return 0;
    }
  }

  // ---- 블록 실행 (줄기 하나 = 제너레이터 하나) ----
  const BREAK = Symbol('break'); const STOP = Symbol('stop');
  const wheels = (l, r) => { s.L = Math.max(-100, Math.min(100, num(l))); s.R = Math.max(-100, Math.min(100, num(r))); };
  function* motion(l, r, secs) {
    secs = num(secs); if (secs < 0) { secs = -secs; l = -l; r = -r; }
    const id = ++wheelId; if (!(secs > 0)) { wheels(0, 0); return; }
    wheels(l, r); const end = s.t + secs;
    while (s.t < end - 1e-9 && wheelId === id) yield;
    if (wheelId === id) wheels(0, 0);
  }
  function* sleep(secs) { const end = s.t + Math.max(0, num(secs)); while (s.t < end - 1e-9) yield; }
  function* run(list, th) {
    for (const b of list || []) {
      th.cur = b._id;
      if (!CONTROL.has(b.type)) th.act = b._id; // 방금 실행한 블록 (묶는 블록 말고, 실제로 무언가를 한 블록)
      const p = b.params || {};
      switch (b.type) {
        case 'wait_second': yield* sleep(val(p.SEC)); break;
        case 'repeat_basic': { const n = Math.floor(num(val(p.N))); for (let i = 0; i < n; i += 1) { const r = yield* run(b.children, th); if (r === BREAK) break; if (r === STOP) return STOP; th.cur = b._id; yield; } break; }
        case 'repeat_inf': for (;;) { const r = yield* run(b.children, th); if (r === BREAK) break; if (r === STOP) return STOP; th.cur = b._id; yield; } break;
        case 'repeat_while_true': for (;;) { const c = !!val(p.COND); if (p.MODE === 'until' ? c : !c) break; const r = yield* run(b.children, th); if (r === BREAK) break; if (r === STOP) return STOP; th.cur = b._id; yield; } break;
        case 'stop_repeat': return BREAK;
        case '_if': if (val(p.COND)) { const r = yield* run(b.children, th); if (r) return r; } break;
        case 'if_else': { const r = yield* run(val(p.COND) ? b.children : b.elseChildren, th); if (r) return r; break; }
        case 'wait_until_true': while (!val(p.COND)) yield; break;
        case 'stop_object': if (p.TARGET === 'all') { s.stopped = true; wheelId += 1; wheels(0, 0); } return STOP;
        case 'choose_project_timer_action': if (p.ACT === 'RESET' || p.ACT === 'START') s.timer0 = s.t; break;
        case 'set_variable': s.vars[p.VAR] = val(p.VALUE); break;
        case 'change_variable': s.vars[p.VAR] = num(s.vars[p.VAR]) + num(val(p.VALUE)); break;
        case 'show_variable': break;
        case 'dialog_time': s.say = String(val(p.TEXT) ?? ''); s.think = p.MODE === 'think'; s.sayUntil = Infinity; yield* sleep(val(p.SEC)); s.say = ''; break;
        case 'dialog': s.say = String(val(p.TEXT) ?? ''); s.think = p.MODE === 'think'; s.sayUntil = Infinity; break;
        case 'ai_tts': s.say = String(val(p.TEXT) ?? ''); s.think = false; s.sayUntil = s.t + 1.5; break;
        case 'ai_tts_wait': s.say = String(val(p.TEXT) ?? ''); s.think = false; s.sayUntil = Infinity; yield* sleep(Math.max(0.8, String(s.say).length * 0.18)); s.say = ''; break;
        case 'ai_video_toggle': s.cam = p.MODE !== 'off'; break;
        case 'ai_recognition_toggle': s.rec[p.MODEL ?? 'hand'] = p.ACT !== 'off'; s.cam = true; break;
        case 'ai_model_classify_video': s.cam = p.ACT !== 'off'; break;
        case 'hamster_move_forward_for_secs': yield* motion(30, 30, val(p.SEC)); break;
        case 'hamster_move_backward_for_secs': yield* motion(-30, -30, val(p.SEC)); break;
        case 'hamster_turn_for_secs': yield* (p.DIR === 'LEFT' ? motion(-30, 30, val(p.SEC)) : motion(30, -30, val(p.SEC))); break;
        case 'hamster_set_both_wheels_to': wheelId += 1; wheels(val(p.L), val(p.R)); break;
        case 'hamster_change_both_wheels_by': wheelId += 1; wheels(s.L + num(val(p.L)), s.R + num(val(p.R))); break;
        case 'hamster_set_wheel_to': { wheelId += 1; const v = num(val(p.V)); wheels(p.SIDE === 'RIGHT' ? s.L : v, p.SIDE === 'LEFT' ? s.R : v); break; }
        case 'hamster_change_wheel_by': { wheelId += 1; const v = num(val(p.V)); wheels(p.SIDE === 'RIGHT' ? s.L : s.L + v, p.SIDE === 'LEFT' ? s.R : s.R + v); break; }
        case 'hamster_stop': wheelId += 1; wheels(0, 0); break;
        case 'hamster_set_led_to': { const c = parseInt(p.COLOR, 10) || 0; if (p.SIDE !== 'RIGHT') s.ledL = c; if (p.SIDE !== 'LEFT') s.ledR = c; break; }
        case 'hamster_clear_led': if (p.SIDE !== 'RIGHT') s.ledL = 0; if (p.SIDE !== 'LEFT') s.ledR = 0; break;
        case 'hamster_beep': { const id = ++noteId; s.buzz = 440; s.beeps += 1; yield* sleep(0.1); if (noteId === id) s.buzz = 0; yield* sleep(0.1); break; }
        case 'hamster_set_buzzer_to': noteId += 1; s.buzz = Math.max(0, num(val(p.V))); if (s.buzz) s.beeps += 1; break;
        case 'hamster_change_buzzer_by': noteId += 1; s.buzz = Math.max(0, s.buzz + num(val(p.V))); break;
        case 'hamster_clear_buzzer': noteId += 1; s.buzz = 0; break;
        case 'hamster_play_note': noteId += 1; s.buzz = 440; s.beeps += 1; break;
        case 'hamster_play_note_for': { const id = ++noteId; const secs = (num(val(p.BEAT)) * 60) / Math.max(1, s.tempo); s.buzz = 440; s.beeps += 1; yield* sleep(Math.max(0, secs - 0.1)); if (noteId === id) s.buzz = 0; yield* sleep(Math.min(0.1, secs)); break; }
        case 'hamster_rest_for': noteId += 1; s.buzz = 0; yield* sleep((num(val(p.BEAT)) * 60) / Math.max(1, s.tempo)); break;
        case 'hamster_set_tempo_to': s.tempo = Math.max(1, num(val(p.V))); break;
        case 'hamster_change_tempo_by': s.tempo = Math.max(1, s.tempo + num(val(p.V))); break;
        default: break; // 가상 주행이 다루지 않는 블록은 건너뛴다 (화면에 목록으로 알린다)
      }
    }
    return undefined;
  }

  const threads = [];
  const start = (hat) => { const th = { cur: hat._id, gen: null, hat }; th.gen = run(hat.children, th); threads.push(th); };
  (tree || []).forEach((hat) => { if (hat.type === 'when_run_button_click') start(hat); });
  const keyHats = (tree || []).filter((h) => h.type === 'when_some_key_pressed');

  function step() {
    if (s.stopped) { s.done = true; s.cur = []; return; }
    // 줄기마다 한 장만큼 나아간다
    for (const th of threads) {
      if (th.end) continue;
      const r = th.gen.next();
      if (r.done) { th.end = true; if (r.value === STOP && s.stopped) break; }
    }
    s.cur = threads.filter((th) => !th.end && th.act).map((th) => th.act);
    // 몸을 움직인다 (두 바퀴의 빠르기 차이로 돈다)
    const vl = HAM.K * s.L; const vr = HAM.K * s.R;
    const v = (vl + vr) / 2; s.th += ((vr - vl) / HAM.BASE) * DT;
    const nx = s.x + v * Math.cos(s.th) * DT; const ny = s.y - v * Math.sin(s.th) * DT;
    const hit = nx < HAM.R || ny < HAM.R || nx > ARENA.w - HAM.R || ny > ARENA.h - HAM.R
      || world.obstacles.some((b) => { const cx = Math.max(b.x, Math.min(nx, b.x + b.w)); const cy = Math.max(b.y, Math.min(ny, b.y + b.h)); return Math.hypot(nx - cx, ny - cy) < HAM.R; });
    s.blocked = hit && Math.abs(v) > 1e-6;
    if (!hit) { s.dist += Math.hypot(nx - s.x, ny - s.y); s.x = nx; s.y = ny; const last = s.trail[s.trail.length - 1]; if (Math.hypot(nx - last[0], ny - last[1]) > 0.4) { s.trail.push([nx, ny]); if (s.trail.length > 900) s.trail.splice(0, 2); } }
    if (s.say && s.t >= s.sayUntil) s.say = '';
    s.t += DT;
    if (threads.every((th) => th.end)) s.done = true; // 블록은 다 실행했다 (바퀴는 정지하기 전까지 계속 돌 수 있다 — 실제 햄스터도 그렇다)
  }

  return {
    state: s, input, world, step,
    /** 글쇠를 눌렀을 때 — 그 글쇠의 시작 블록 줄기를 새로 돌린다 */
    press(key) { keyHats.filter((h) => (h.params?.KEY) === key).forEach(start); },
    sensors: () => ({ leftProximity: prox('L'), rightProximity: prox('R'), leftFloor: floor('L'), rightFloor: floor('R') }),
    allEnded: () => threads.every((th) => th.end),
  };
}

/** 이 조립도에 어울리는 바닥 — 근접 센서를 쓰면 장애물 하나, 바닥 센서를 쓰면 검은 선 */
export function defaultWorld(needs) {
  return {
    obstacles: needs.prox ? [{ x: 27, y: ARENA.h / 2 - 4.5, w: 4.5, h: 9 }] : [],
    track: needs.floor ? { cx: ARENA.w / 2, cy: ARENA.h / 2, rx: 10, ry: 3, r: 8 } : null,
  };
}
