import { defineConfig } from 'vite';

const apiPort = process.env.IGROLET_API_PORT || '3001';
if (!/^\d{1,5}$/.test(apiPort) || Number(apiPort) < 1 || Number(apiPort) > 65535) throw new Error('Invalid IGROLET_API_PORT');

export default defineConfig(({mode}) => ({
  // The player is imported from a sibling project with its own node_modules.
  resolve: { dedupe: ['react', 'react-dom'] },
  server: {
    fs: {
      allow: ['..'],
      deny: ['.env', '.env.*', '*.{crt,pem,key}', '**/.git/**', '**/server/.local/**']
    },
    proxy: {
      ...(process.env.VITE_LOCAL_DICTATION === 'true' ? {
        '^/api/local-dictation(?:/|$)': { target: 'http://127.0.0.1:8790', changeOrigin: true },
      } : {}),
      '/api': {
        target: `http://127.0.0.1:${mode === 'lab' ? '3917' : apiPort}`,
        timeout: mode === "lab" ? 610000 : undefined,
        changeOrigin: true,
        headers: {
          Origin: 'http://localhost:5173'
        }
      }
    }
  }
}));

