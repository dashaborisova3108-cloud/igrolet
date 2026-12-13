import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../../quest-player/src/game-hud.css';
import { App } from './App';
import './styles.css';
import './storybook-shell.css';

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      /* Service worker registration is optional in dev/preview */
    });
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
