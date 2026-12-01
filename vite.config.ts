import react from '@vitejs/plugin-react'
import { cloudflare } from '@cloudflare/vite-plugin'
import { defineConfig } from 'vite'
import { spawnSync } from 'node:child_process'

const revision = process.env.WORKERS_CI_COMMIT_SHA ||
  spawnSync('git', ['rev-parse', 'HEAD'], {encoding: 'utf8'}).stdout?.trim() || 'local'

// https://vite.dev/config/
export default defineConfig({
  define: { __TRACECLEAN_BUILD__: JSON.stringify(revision) },
  plugins: [react(), cloudflare({ remoteBindings: process.env.TRACECLEAN_REMOTE_AI === '1' })],
})
