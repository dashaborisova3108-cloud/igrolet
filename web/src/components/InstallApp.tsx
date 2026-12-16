import { useEffect, useState } from 'react';
import './install-app.css';

type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

export function InstallApp() {
  const [available, setAvailable] = useState<InstallEvent | null>(null);
  const [installed, setInstalled] = useState(() =>
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true);

  useEffect(() => {
    const capture = (event: Event) => {
      event.preventDefault();
      setAvailable(event as InstallEvent);
    };
    const done = () => { setInstalled(true); setAvailable(null); };
    window.addEventListener('beforeinstallprompt', capture);
    window.addEventListener('appinstalled', done);
    return () => {
      window.removeEventListener('beforeinstallprompt', capture);
      window.removeEventListener('appinstalled', done);
    };
  }, []);

  async function install() {
    if (!available) return;
    try {
      await available.prompt();
      const choice = await available.userChoice;
      if (choice.outcome === 'accepted') setInstalled(true);
    } catch {
      // If the browser cannot show its native prompt, install from its menu.
    } finally {
      setAvailable(null);
    }
  }

  if (installed || !available) return null;
  return <button type="button" className="install-app-button" onClick={() => void install()} aria-label="Установить приложение">
    <span aria-hidden="true">↓</span><span className="install-app-label">Установить</span>
  </button>;
}
