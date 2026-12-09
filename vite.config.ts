import { defineConfig } from 'vitest/config';
import { resolveBase } from './config/site.mjs';
export default defineConfig({
  base: resolveBase(),
  build: { target: 'es2022', rollupOptions: { output: { manualChunks: { three: ['three'] } } } },
  test: { environment: 'jsdom', include: ['tests/**/*.test.ts'], restoreMocks: true, clearMocks: true },
});
