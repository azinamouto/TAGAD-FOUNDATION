import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(({ command }) => {
  return {
    root: path.resolve(__dirname),
    // Vercel serves the SPA and its API together. Never ship a local .env URL.
    define: command === 'build' && process.env.VERCEL === '1' ? {
      'import.meta.env.VITE_API_BASE_URL': JSON.stringify('/api'),
    } : undefined,
    plugins: [react(), tailwindcss()],
   resolve: {
  alias: {
    '@': path.resolve(__dirname, './src'),
  },
  dedupe: ['react', 'react-dom'],
},
    server: {
      proxy: { '/api': { target: 'http://127.0.0.1:3000', changeOrigin: true } },
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify - file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
    },
  };
});
