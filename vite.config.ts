/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // GitHub Pages serves the site from /<repo name>/ (case-sensitive),
  // so the deploy workflow passes the exact path in PAGES_BASE.
  base: process.env.PAGES_BASE ?? '/',
  test: {
    include: ['src/**/*.test.ts'],
  },
})
