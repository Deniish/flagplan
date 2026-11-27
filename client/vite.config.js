import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Browser talks only to our server. The Flagsmith token never reaches the client.
    proxy: { '/api': 'http://localhost:8787' },
  },
})
