import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    include: [
      'nomag-lib/src/**/*.test.{ts,tsx}',
      'nomag/src/**/*.test.{ts,tsx}',
      'module-*/src/**/*.test.{ts,tsx}'
    ]
  }
});
