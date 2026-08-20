import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const external = [
  '@react-three/fiber',
  '@react-three/postprocessing',
  'postprocessing',
  'react',
  'react-dom',
  'react/jsx-runtime',
  'three',
]

export default defineConfig({
  plugins: [react()],
  build: {
    lib: {
      entry: fileURLToPath(new URL('./src/index.ts', import.meta.url)),
      formats: ['es'],
      fileName: 'index',
    },
    rollupOptions: {
      external,
    },
  },
})
