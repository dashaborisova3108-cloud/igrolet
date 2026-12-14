import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../../quest-player/src/game-hud.css';
import { installGameAudio } from './game-audio';
import { App } from './App';
import './styles.css';
import './storybook-shell.css';
import './starry.css';

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      /* Service worker registration is optional in dev/preview */
    });
  });
}

const disposeGameAudio = installGameAudio();
if (import.meta.hot) import.meta.hot.dispose(disposeGameAudio);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
