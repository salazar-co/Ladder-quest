/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // GitHub Pages serves the site from /ladder-quest/
  base: process.env.GITHUB_PAGES ? '/ladder-quest/' : '/',
  test: {
    include: ['src/**/*.test.ts'],
  },
})
