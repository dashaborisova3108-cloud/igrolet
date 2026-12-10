import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    fs: {
      allow: [
        fileURLToPath(new URL('.', import.meta.url)),
        fileURLToPath(new URL('../shared/walk/', import.meta.url)),
        fileURLToPath(new URL('../shared/contracts/', import.meta.url)),
      ],
    },
  },
});
