import { useState } from 'react';
import { advanceAction, canChoose, chooseAction, isVisible, startGame, type Game, type QuestAction } from './game';

export function QuestPlayer({ game }: { game: Game }) {
  const [progress, setProgress] = useState(() => startGame(game));
  const { sceneId, inventory, pending } = progress;
  const scene = game.scenes[sceneId];
  const actions = scene.actions.filter((action) => isVisible(action, progress));
  const art = scene.art;
  const dark = art?.lightFlag && !progress.flags.includes(art.lightFlag);

  function choose(action: QuestAction) {
    setProgress((current) => current.sceneId === sceneId ? chooseAction(current, action) : current);
  }

  function advance() {
    setProgress(advanceAction);
  }

  return (
    <main className="quest" aria-labelledby="quest-title">
      <div className="quest-frame">
        <header className="quest-header quest-topbar">
          <h1 id="quest-title">{game.title}</h1>
          <div className="quest-inventory" aria-live="polite" aria-atomic="true">
            <span className="quest-inventory-label">Сумка</span>
            {inventory.length ? inventory.map((id) => (
              <span className="quest-item" key={id}>
                {game.itemImages?.[id] && <img src={game.itemImages[id]} alt="" />}
                {game.items[id]}
              </span>
            )) : <span className="quest-empty">Пусто</span>}
          </div>
        </header>
        <div className={`quest-layout${art ? ' quest-illustrated' : ''}`}>
          {art && (
            <div className={`quest-art${dark ? ' quest-art-dark' : ''}`}>
              <img className="quest-background" src={art.background} alt="" />
              {art.decoration && (
                <img className="quest-decoration" src={art.decoration.image} alt=""
                  style={{ left: `${art.decoration.x}%`, top: `${art.decoration.y}%`, width: `${art.decoration.width}%` }} />
              )}
              {actions.map((action) => {
                const spot = action.hotspot;
                if (!spot) return null;

                return (
                  <button className={`quest-hotspot${spot.image ? ' quest-sprite' : ''}`} type="button" key={action.label}
                    aria-label={action.label} title={action.label} disabled={Boolean(pending) || !canChoose(action, progress)}
                    onClick={() => choose(action)}
                    style={{ left: `${spot.x}%`, top: `${spot.y}%`, width: spot.width ? `${spot.width}%` : undefined }}>
                    {spot.image ? <img src={spot.image} alt="" /> : action.label}
                  </button>
                );
              })}
            </div>
          )}
          <section className="quest-panel" aria-labelledby="scene-title">
            <div className="quest-story" aria-live="polite" aria-atomic="true">
              <h2 id="scene-title">{scene.title}</h2>
              <p>{dark ? scene.text : scene.litText ?? scene.text}</p>
              {pending && <p className="quest-consequence">{pending.text}</p>}
            </div>
            <div className="quest-actions">
              {pending ? (
                <button type="button" onClick={advance}>
                  {game.scenes[pending.nextScene].actions.length ? 'Дальше' : 'Узнать финал'}
                </button>
              ) : scene.actions.length ? (
                actions.map((action) => {
                  const available = canChoose(action, progress);
                  const effect = action.itemEffect;

                  return (
                    <div className={`quest-action${!action.itemEffect && !action.setsFlag ? ' quest-action-navigation' : ''}`} key={action.label}>
                      <button type="button" disabled={!available} onClick={() => choose(action)}>
                        {action.label}
                      </button>
                      {!available && effect && <p>{action.unavailableText ?? `Нужный предмет — ${game.items[effect.itemId]}.`}</p>}
                    </div>
                  );
                })
              ) : (
                <button type="button" onClick={() => setProgress(startGame(game))}>Сыграть ещё раз</button>
              )}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
