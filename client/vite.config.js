import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const { API_PROXY_TARGET } = loadEnv(mode, process.cwd(), 'API_');

  return {
    plugins: [react()],
    server: {
      port: 5173,
      strictPort: true,
      proxy: {
        '/api': mode === 'demo' ? 'http://127.0.0.1:5001' : API_PROXY_TARGET || 'http://127.0.0.1:5000',
      },
    },
  };
});
