import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { licenceText } from './scripts/licences.ts'

/** The only outside host is the optional street map. Vite's dev server needs an inline script, so this is for builds. */
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://tiles.openfreemap.org",
  "connect-src 'self' https://tiles.openfreemap.org",
  "worker-src 'self' blob:",
  "font-src 'self' data:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

export default defineConfig({
  base: './',
  plugins: [react(), {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }],
  }, {
    name: 'third-party-licences',
    apply: 'build',
    generateBundle() { this.emitFile({ type: 'asset', fileName: 'third-party-licences.txt', source: licenceText() }) },
  }, {
    name: 'licence-and-notice',
    apply: 'build',
    // The root LICENSE and NOTICE ship as text files, the same way as the third-party licences.
    generateBundle() {
      for (const name of ['LICENSE', 'NOTICE']) {
        this.emitFile({ type: 'asset', fileName: `${name}.txt`, source: readFileSync(name, 'utf8') })
      }
    },
  }],
  build: { chunkSizeWarningLimit: 1500, rollupOptions: { input: ['index.html', 'case-study.html', 'next-door.html'] } },
})
