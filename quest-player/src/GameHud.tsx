import { type ReactNode } from 'react';
import './game-hud.css';

const icons = {
  back: 'M20 12H5m7-7-7 7 7 7',
  restart: 'M4 10a8 8 0 1 1 1 7M4 4v6h6',
  expand: 'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
  collapse: 'M4 9h5V4m6 0v5h5m0 6h-5v5m-6 0v-5H4',
};

function Control({ icon, label, onClick }: { icon: keyof typeof icons; label: string; onClick: () => void }) {
  return <button type="button" className="game-hud-button" aria-label={label} title={label} onClick={onClick}>
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d={icons[icon]} />
    </svg>
  </button>;
}

export function GameHud({ title, titleId, hint, stage, stageCount, status, onBack, onRestart, onFullscreen, fullscreen }: {
  title: string; titleId?: string; hint?: ReactNode; stage: number; stageCount: number; status?: ReactNode;
  onBack?: () => void; onRestart: () => void; onFullscreen?: () => void; fullscreen: boolean;
}) {
  return <header className="game-hud">
    <div className="game-hud-controls" role="group" aria-label="Управление игрой">
      {onBack && <Control icon="back" label="Назад в меню игры" onClick={onBack} />}
      <Control icon="restart" label="Начать заново" onClick={onRestart} />
      {onFullscreen && <Control icon={fullscreen ? 'collapse' : 'expand'}
        label={fullscreen ? 'Выйти из полного экрана' : 'На весь экран'} onClick={onFullscreen} />}
    </div>
    <div className="game-hud-copy">
      <p className="game-hud-stage">Сцена {stage} из {stageCount}</p>
      <h1 id={titleId}>{title}</h1>
      {hint && <p className="game-hud-hint" aria-live="polite">{hint}</p>}
    </div>
    {status && <div className="game-hud-status">{status}</div>}
  </header>;
}

export function GameBackpack({ slots, icon = '🎒' }: { slots: ReactNode[]; icon?: ReactNode }) {
  return <section className="game-backpack" aria-label="Рюкзак">
    <span className="game-backpack-icon" aria-hidden="true">{icon}</span>
    <ol aria-live="polite">
      {slots.map((item, index) => <li key={index} aria-label={item ? undefined : 'Пустая ячейка'}>{item}</li>)}
    </ol>
  </section>;
}
