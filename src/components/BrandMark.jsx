// 코드 커넥트 마크 — 블록 두 개가 맞물리는 모양 (직접 그림)
import React from 'react';

export default function BrandMark({ size = 36, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" className={className} aria-hidden="true">
      <rect width="36" height="36" rx="10" fill="#a3e635" />
      {/* 위 블록 — 아래로 내민 돌기 */}
      <path d="M8 9.5h20a1.5 1.5 0 0 1 1.5 1.5v5a1.5 1.5 0 0 1-1.5 1.5H18.6l-1.7 2.2h-2.6l-1.7-2.2H8A1.5 1.5 0 0 1 6.500 16v-5A1.5 1.5 0 0 1 8 9.5z" fill="#0b1220" />
      {/* 아래 블록 — 돌기를 받는 홈 */}
      <path d="M8 19.800h3.700l1.900 2.400h4l1.900-2.400H24a1.5 1.5 0 0 1 1.5 1.5v4.200A1.5 1.5 0 0 1 24 27H8a1.5 1.5 0 0 1-1.5-1.5v-4.200a1.5 1.5 0 0 1 1.500-1.500z" fill="#0b1220" opacity=".62" />
    </svg>
  );
}

/** 캔버스(공유 그림)에 같은 마크를 그린다 */
export function drawBrandMark(ctx, x, y, s = 40) {
  const k = s / 36; ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  ctx.fillStyle = '#a3e635'; ctx.beginPath(); ctx.roundRect(0, 0, 36, 36, 10); ctx.fill();
  ctx.fillStyle = '#0b1220'; ctx.fill(new Path2D('M8 9.5h20a1.5 1.5 0 0 1 1.5 1.5v5a1.5 1.5 0 0 1-1.5 1.5H18.6l-1.7 2.2h-2.6l-1.7-2.2H8A1.5 1.5 0 0 1 6.5 16v-5A1.5 1.5 0 0 1 8 9.5z'));
  ctx.globalAlpha = 0.62; ctx.fill(new Path2D('M8 19.8h3.7l1.9 2.4h4l1.9-2.4H24a1.5 1.5 0 0 1 1.5 1.5v4.2A1.5 1.5 0 0 1 24 27H8a1.5 1.5 0 0 1-1.5-1.5v-4.2a1.5 1.5 0 0 1 1.5-1.5z'));
  ctx.restore();
}
