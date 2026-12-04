import { defineConfig } from 'vitest/config';

// base: './' keeps every asset path relative, so the same build works at
// https://<user>.github.io/<repo>/ and from a local preview.
export default defineConfig({
  base: './',
  build: { target: 'es2022', sourcemap: false },
  test: { include: ['tests/**/*.test.ts'] },
});
