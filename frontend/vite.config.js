import { defineConfig, loadEnv } from 'vite';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const proxy = { '/api': { target: env.DEV_API_TARGET || 'http://127.0.0.1:3001' } };
  return { plugins: [tailwindcss()], server: { proxy }, preview: { proxy } };
});
