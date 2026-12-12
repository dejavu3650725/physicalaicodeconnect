import React from 'react';

/**
 * 교구 그림 — 네 교구를 같은 선 굵기·같은 시점(위에서 본 모습)으로 직접 그렸다.
 * 색은 currentColor(선)와 --kit(교구 색) 두 가지만 쓴다. 이모지 대신 어디서나 이 그림을 쓴다.
 */
const ART = {
  // 햄스터 로봇 — 위에서 본 몸통, 양쪽 바퀴, 앞쪽 근접 센서 둘, LED 둘
  hamster: (
    <>
      <rect className="ki-wheel" x="9" y="12" width="5" height="16" rx="2.5" fill="currentColor" opacity=".55" />
      <rect className="ki-wheel" x="34" y="12" width="5" height="16" rx="2.5" fill="currentColor" opacity=".55" />
      <rect x="13" y="8" width="22" height="30" rx="8" fill="none" stroke="currentColor" strokeWidth="2.6" />
      <circle className="ki-led" cx="19" cy="15" r="2.6" fill="var(--kit)" /><circle className="ki-led" cx="29" cy="15" r="2.6" fill="var(--kit)" />
      <path d="M19 8V5M29 8V5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M20 30h8" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" opacity=".55" />
    </>
  ),
  // 마이크로비트 — 보드, 5×5 LED(하트), 버튼 A·B, 아래 핀
  microbit: (
    <>
      <rect x="7" y="9" width="34" height="27" rx="5" fill="none" stroke="currentColor" strokeWidth="2.6" />
      {[[20, 16], [28, 16], [16, 20], [24, 20], [32, 20], [20, 24], [28, 24], [24, 28]].map(([x, y], i) => <circle key={`${x}-${y}`} className="ki-led" style={{ '--d': i }} cx={x} cy={y} r="1.7" fill="var(--kit)" />)}
      <circle cx="11.5" cy="22" r="1.9" fill="currentColor" opacity=".6" /><circle cx="36.5" cy="22" r="1.9" fill="currentColor" opacity=".6" />
      <path d="M12 36v4M18 36v4M24 36v4M30 36v4M36 36v4" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" opacity=".55" />
    </>
  ),
  // 토리 드론 — 몸통과 네 프로펠러 가드
  tory: (
    <>
      <path d="M16 16l16 16M32 16L16 32" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
      {[[12, 12], [36, 12], [12, 36], [36, 36]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="6.2" fill="none" stroke="currentColor" strokeWidth="2.6" />)}
      {[[12, 12], [36, 12], [12, 36], [36, 36]].map(([x, y]) => <path key={`d${x}-${y}`} className="ki-rotor" style={{ transformOrigin: `${x}px ${y}px` }} d={`M${x - 4.6} ${y}h9.2`} stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" opacity=".8" />)}
      <rect x="18.5" y="18.5" width="11" height="11" rx="3.5" fill="var(--kit)" />
    </>
  ),
  // 스파이크 프라임 허브 — 허브 몸통, 5×5 화면, 가운데 버튼, 양옆 포트
  spike: (
    <>
      <rect x="11" y="6" width="26" height="36" rx="5" fill="none" stroke="currentColor" strokeWidth="2.6" />
      {[18, 22, 26, 30].flatMap((x) => [12, 16, 20].map((y) => <rect key={`${x}-${y}`} x={x - 1.3} y={y - 1.3} width="2.6" height="2.6" rx=".6" fill="currentColor" opacity=".5" />))}
      <circle className="ki-led" cx="24" cy="31" r="4.6" fill="var(--kit)" />
      <path d="M7 14h4M7 22h4M7 30h4M37 14h4M37 22h4M37 30h4" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" opacity=".55" />
    </>
  ),
};

export default function KitIcon({ id, size = 28, color, className = '', style, live = false }) {
  const art = ART[id] || ART.hamster;
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} className={`${className} ${live ? 'kit-live' : ''}`} style={{ '--kit': color || 'currentColor', flexShrink: 0, ...style }} aria-hidden="true" focusable="false">
      {art}
    </svg>
  );
}

/** 짙은 타일 위의 교구 그림 — 목록·탭·카드에서 같은 모양으로 */
export function KitTile({ hw, size = 44, className = '' }) {
  return (
    <span className={`kit-tile ${className}`} style={{ width: size, height: size, '--kit': hw?.color }}>
      <KitIcon id={hw?.id} size={Math.round(size * 0.64)} color={hw?.color} />
    </span>
  );
}

/** 수준 표시 — 기초·기본·심화를 막대 1·2·3칸으로 (이모지 대신) */
export function LevelBars({ level = 'basic', size = 14, color = 'currentColor', className = '' }) {
  const n = level === 'advanced' ? 3 : level === 'standard' ? 2 : 1;
  return (
    <svg viewBox="0 0 14 14" width={size} height={size} className={className} style={{ flexShrink: 0, display: 'inline-block', verticalAlign: '-0.12em' }} aria-hidden="true" focusable="false">
      {[0, 1, 2].map((i) => <rect key={i} x={1 + i * 4.5} y={9 - i * 3.5} width="3" height={4 + i * 3.5} rx="1" fill={color} opacity={i < n ? 1 : 0.25} />)}
    </svg>
  );
}
