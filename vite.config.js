import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { PLATFORMS } from './src/blocks/engine.js'

// 첫 화면 '검증된 실제 블록' 숫자를 카탈로그에서 직접 센다(손으로 적은 숫자가 어긋나지 않게)
const BLOCK_COUNT = Object.values(PLATFORMS).reduce((n, p) => n + p.blocks.length, 0)

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  define: { 'import.meta.env.VITE_BLOCK_COUNT': JSON.stringify(String(BLOCK_COUNT)) },
})
