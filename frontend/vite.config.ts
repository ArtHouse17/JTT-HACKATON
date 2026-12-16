import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'

const target = process.env.API_TARGET ?? 'http://127.0.0.1:8080'
const proxy = { '/api': target, '/openapi.yaml': target }

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'style-licenses',
      generateBundle() {
        for (const pkg of ['@fontsource-variable/noto-sans', 'tailwindcss']) {
          const fileName = 'licenses/' + pkg.split('/').at(-1) + '.txt'
          const source = readFileSync(new URL('./node_modules/' + pkg + '/LICENSE', import.meta.url), 'utf8')
          this.emitFile({ type: 'asset', fileName, source })
        }
      },
    },
  ],
  build: { license: { fileName: 'licenses/packages.txt' } },
  server: { host: '127.0.0.1', proxy },
  preview: { host: '127.0.0.1', proxy },
})
