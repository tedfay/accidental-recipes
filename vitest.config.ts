import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// tsconfig.json keeps "jsx": "preserve" for Next.js, so tests set the JSX
// transform here, and repeat tsconfig's "@/*" path alias. Only the repo's
// own test files run.
export default defineConfig({
  oxc: {
    jsx: { runtime: 'automatic' },
  },
  resolve: {
    alias: { '@': fileURLToPath(new URL('.', import.meta.url)) },
  },
  test: {
    include: ['{app,components,lib,scripts}/**/*.test.{ts,tsx}'],
  },
});
