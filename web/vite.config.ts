import { defineConfig } from 'vite';

export default defineConfig({
  // The player is imported from a sibling project with its own node_modules.
  resolve: { dedupe: ['react', 'react-dom'] },
  server: {
    fs: {
      allow: ['..']
    },
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3001',
        changeOrigin: true,
        headers: {
          Origin: 'http://localhost:5173'
        }
      }
    }
  }
});
