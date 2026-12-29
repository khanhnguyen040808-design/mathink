import { defineConfig } from 'vite';

export default defineConfig({
  base: '/',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    target: 'es2022',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          math: ['mathjs'],
          katex: ['katex']
        }
      }
    }
  },
  optimizeDeps: {
    include: ['katex', 'mathjs', 'jspdf', 'lucide']
  }
});
