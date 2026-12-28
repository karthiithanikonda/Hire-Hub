import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const api = 'http://localhost:4300'

export default defineConfig({
  root: 'client',
  plugins: [react()],
  build: { outDir: '../dist', emptyOutDir: true },
  server: {
    port: 5180,
    proxy: { '/api': api, '/socket.io': { target: api, ws: true } },
  },
})
