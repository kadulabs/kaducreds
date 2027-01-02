import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const server = 'http://127.0.0.1:8080'

export default defineConfig({
  plugins: [react()],
  // A university can put it inside another web: `https://www.example.org/credentials/`.
  base: './',
  // The policy of the server refuses what is written inside the page, such as a small image or font.
  build: { assetsInlineLimit: 0 },
  server: { host: '127.0.0.1', proxy: { '/api': server, '/brand': server } },
})
