import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

// The landing page is at / and the editor at /app/. The licenses of the packages in the build are published with it.
export default defineConfig({ plugins: [react()], build: { license: { fileName: 'licenses.md' }, rollupOptions: { input: ['index.html', 'app/index.html'] } }, test: { setupFiles: 'src/atlas.setup.ts', testTimeout: 30_000 } })
