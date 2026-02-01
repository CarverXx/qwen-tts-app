import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import backendPlugin from './vite-backend-plugin'

export default defineConfig({
  plugins: [react(), tailwindcss(), backendPlugin()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
        timeout: 60000000,       // ~16.7 hours — effectively no timeout for LLM + TTS
        proxyTimeout: 60000000,
      },
    },
  },
})
