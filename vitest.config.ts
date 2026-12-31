import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          include: ['packages/*/test/**/*.test.ts', 'tests/*.test.ts'],
          // The commands are other processes, and in a busy machine they take some seconds to start.
          testTimeout: 60_000,
          hookTimeout: 60_000,
        },
      },
      // Against programs that are not ours. They need Docker, and take a few minutes.
      {
        test: {
          name: 'interop',
          include: ['tests/interop/*.test.ts'],
          testTimeout: 120_000,
          hookTimeout: 600_000,
        },
      },
    ],
  },
})
