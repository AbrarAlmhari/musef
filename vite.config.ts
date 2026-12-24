import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { devServer } from './scripts/dev-server.ts';

// Never use `define` or a VITE_ prefix for secrets: both end up in the browser's files.
export default defineConfig({
  plugins: [react(), devServer()],
  server: { port: 3000 },
  test: { include: ['tests/**/*.test.ts'] },
});
