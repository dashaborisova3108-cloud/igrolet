import { useEffect, useRef, useState } from 'react';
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
  const dialog = useRef<HTMLDialogElement>(null);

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
    if (!available) { dialog.current?.showModal(); return; }
    try {
      await available.prompt();
      await available.userChoice;
    } catch {
      dialog.current?.showModal();
    } finally {
      setAvailable(null);
    }
  }

  if (installed) return null;
  return <>
    <button type="button" className="install-app-button" onClick={() => void install()} aria-label="Установить приложение">
      <span aria-hidden="true">↓</span><span className="install-app-label">Установить</span>
    </button>
    <dialog ref={dialog} className="install-app-dialog">
      <h2>Игролёт на телефоне</h2>
      <p>Открой эту страницу в Chrome или Safari по защищённой ссылке.</p>
      <p><strong>Android</strong> — меню браузера ⋮ → «Установить приложение» или «Добавить на главный экран».</p>
      <p><strong>iPhone</strong> — в Safari нажми «Поделиться» → «На экран Домой».</p>
      <button type="button" onClick={() => dialog.current?.close()}>Понятно</button>
    </dialog>
  </>;
}
