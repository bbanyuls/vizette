import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The landing page is at / and the editor at /app/.
export default defineConfig({ plugins: [react()], build: { rollupOptions: { input: ['index.html', 'app/index.html'] } } })
