import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const cms = env.CMS_PROXY_ORIGIN || 'http://127.0.0.1:8000';
  const proxy = Object.fromEntries(
    ['/api', '/docs', '/openapi.json', '/redoc'].map((route) => [route, { target: cms, changeOrigin: true }]),
  );
  return {
    server: { host: '127.0.0.1', port: 5173, strictPort: true, proxy },
    preview: { host: '127.0.0.1', port: 5173, strictPort: true, proxy },
  };
});
