import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { port: 5173, open: true },
  /* Some document libraries (pptxgenjs / jszip builds) expect a Node-style
     `global`. Mapping it to globalThis prevents a hard crash on import. */
  define: { global: 'globalThis' },
  build: { target: 'es2022', chunkSizeWarningLimit: 1800 },
  optimizeDeps: {
    include: ['jspdf', 'jszip', 'pdf-lib', 'pptxgenjs'],
    esbuildOptions: {
      target: 'es2022',
      define: { global: 'globalThis' }
    }
  }
});