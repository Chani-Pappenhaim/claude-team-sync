import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    exclude: process.env.STRYKER_MUTATOR_WORKER ? ['test/e2e.test.ts'] : [],
    testTimeout: 20_000,
    coverage: { provider: 'v8', include: ['src/**'], exclude: ['src/entry/**', 'src/app/ports.ts', 'src/adapters/toast.ts'] },
  },
});
