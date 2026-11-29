import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const port = Number(env.VITE_PORT) || 5174
  const flagplanTarget = env.VITE_FLAGPLAN_API_URL || 'http://127.0.0.1:8787'
  const apiPrefix = env.VITE_API_PREFIX || '/api'

  return {
    base: env.VITE_BASE_PATH || '/',
    plugins: [react(), tailwindcss()],
    server: {
      port,
      strictPort: true,
      proxy: {
        [apiPrefix]: {
          target: flagplanTarget,
          changeOrigin: true,
        },
      },
    },
    preview: {
      port,
      strictPort: true,
    },
  }
})
