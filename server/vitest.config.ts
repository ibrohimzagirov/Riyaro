// Тесты сервера: Vitest + SWC (esbuild не умеет emitDecoratorMetadata, без него не работает DI Nest).
import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    root: './',
    include: ['src/**/*.spec.ts'],
    env: { DATABASE_URL: 'postgres://unused/test', JWT_SECRET: 'test-secret', NODE_ENV: 'test' },
  },
  plugins: [swc.vite({ module: { type: 'es6' } })],
});
