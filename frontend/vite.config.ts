import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(({ command }) => {
  return {
    root: path.resolve(__dirname),
    // A developer's local .env must never bake localhost into a deployment.
    define: command === 'build' ? {
      'import.meta.env.VITE_API_BASE_URL': JSON.stringify(process.env.VERCEL === '1' ? '/api' : process.env.VITE_API_BASE_URL || '/api'),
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
