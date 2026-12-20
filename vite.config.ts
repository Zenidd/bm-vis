import { defineConfig } from 'vite'

// Relative base so the build works on GitHub Pages (/bm-vis/) and from any static host.
export default defineConfig({
  base: './',
  test: { include: ['tests/**/*.test.ts'] },
})
