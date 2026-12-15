import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    setupFiles: ['./scripts/rargb-enhanced/tests/setup.js'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['scripts/**/*.user.js', 'tools/**/*.js'],
    },
  },
});
