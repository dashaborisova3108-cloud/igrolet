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

export function GameHud({ title, titleId, hint, mobileHint, stage, stageCount, status, onBack, onRestart, onFullscreen, fullscreen, compactHint }: {
  title: string; titleId?: string; hint?: ReactNode; stage: number; stageCount: number; status?: ReactNode;
  onBack?: () => void; onRestart: () => void; onFullscreen?: () => void; fullscreen: boolean; compactHint?: boolean; mobileHint?: ReactNode;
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
      {hint && (compactHint ? <>
        <p className="game-hud-hint game-hud-hint-full" aria-live="polite">{hint}</p>
        <details className="game-hud-hint-short"><summary>Подсказка</summary><p>{mobileHint ?? hint}</p></details>
      </> : <p className="game-hud-hint" aria-live="polite">{hint}</p>)}
    </div>
    {status && <div className="game-hud-status">{status}</div>}
  </header>;
}

export function GameBackpack({ slots, icon = <BackpackIcon /> }: { slots: ReactNode[]; icon?: ReactNode }) {
  return <section className="game-backpack" aria-label="Рюкзак">
    <span className="game-backpack-icon" aria-hidden="true">{icon}</span>
    <ol aria-live="polite">
      {slots.map((item, index) => <li key={index} aria-label={item ? undefined : 'Пустая ячейка'}>{item}</li>)}
    </ol>
  </section>;
}

function BackpackIcon() {
  return <svg viewBox="0 0 48 48" aria-hidden="true">
    <path d="M17 11V8a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v3" fill="none" stroke="#ffda91" strokeWidth="3" strokeLinecap="round"/>
    <rect x="7" y="12" width="34" height="31" rx="8" fill="var(--game-hud-border, #72588a)" stroke="#f4c989" strokeWidth="2"/>
    <rect x="11" y="10" width="26" height="31" rx="8" fill="#ffe5ab" stroke="#bc8d66" strokeWidth="1.5"/>
    <path d="M13 18a6 6 0 0 1 6-6h10a6 6 0 0 1 6 6v3a3 3 0 0 1-3 3H16a3 3 0 0 1-3-3Z" fill="#f3b77f"/>
    <rect x="16" y="24" width="16" height="12" rx="4" fill="var(--game-hud-surface, #8972a6)"/>
    <path d="m24 25 1.3 2.6 2.9.4-2.1 2 .5 2.9-2.6-1.4-2.6 1.4.5-2.9-2.1-2 2.9-.4Z" fill="#fff1b7"/>
  </svg>;
}

export function GamePlayIcon() {
  return <svg className="game-play-icon" aria-hidden="true" viewBox="0 0 24 24">
          <path fill="currentColor" d="M5 5.2c0-1.6 1.7-2.6 3.1-1.8l12 6.8a2.1 2.1 0 0 1 0 3.6l-12 6.8C6.7 21.4 5 20.4 5 18.8Z"/>
        </svg>;
}
