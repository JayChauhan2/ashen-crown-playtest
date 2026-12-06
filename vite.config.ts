import { defineConfig } from 'vite';
const basePort = Number(process.env.ASHEN_PORT || 5180);
const proxy = {
  '/courier/infer': {
    target: `http://127.0.0.1:${basePort + 2}`,
    rewrite: () => '/v1/chat/completions',
  },
  '/council/infer': {
    target: `http://127.0.0.1:${basePort + 1}`,
    rewrite: () => '/v1/chat/completions',
  },
};
export default defineConfig({
  optimizeDeps: { exclude: ['@mlc-ai/web-llm'] },
  server: {
    proxy,
    watch: {
      ignored: [
        '**/test-results/**',
        '**/playwright-report/**',
        '**/artifacts/**',
        '**/models/**',
        '**/.local/**',
      ],
    },
  },
  preview: { proxy },
});
