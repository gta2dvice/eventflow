import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const proxy = { '/api': { target: env.DEV_API_TARGET || 'http://localhost:5000' } };
  return { cacheDir: process.env.ENABLE_DEMO_MODE === 'true' ? 'node_modules/.vite-demo' : undefined, define: { __LOCAL_RECORDING_PASSWORD__: JSON.stringify(command === 'serve' && process.env.ENABLE_DEMO_MODE === 'true' ? process.env.EVENTFLOW_LOCAL_PASSWORD || '' : '') }, plugins: [react(), tailwindcss()], server: { proxy }, preview: { proxy } };
});
