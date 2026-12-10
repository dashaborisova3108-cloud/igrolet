import { createRoot } from 'react-dom/client';
import { QuestPlayer } from './QuestPlayer';
import { BearWalk } from './BearWalk';
import lighthouseGame from './lighthouse-game.json';
import greenhouseGame from './greenhouse-game.json';
import lockedKeyGame from './locked-key-game.json';
import { validateGame } from './validate-game';
import './quest.css';

const quest = new URLSearchParams(location.search).get('quest');
const game = quest === 'lighthouse' ? lighthouseGame : quest === 'locked-key' ? lockedKeyGame : greenhouseGame;
const validation = validateGame(game);

createRoot(document.getElementById('root')!).render(!quest ? <BearWalk /> : validation.ok ? (
  <QuestPlayer game={validation.game} />
) : (
  <main className="quest">
    <header className="quest-header"><h1>Квест не прошёл проверку</h1></header>
    <div className="quest-body">
      <p>{validation.message}</p>
      <a href="/">Открыть рабочий квест</a>
    </div>
  </main>
));
