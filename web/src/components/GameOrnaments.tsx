import type { CSSProperties } from 'react';
import './game-ornaments.css';

const designs = {
  forest: { ink: '#122d24', glow: '#345942', highlights: ['#a8c987', '#e7bf6a'], symbols: '❧♣✦·' },
  garden: { ink: '#242e31', glow: '#465643', highlights: ['#f3a5ab', '#edcc78'], symbols: '✿✾❧·' },
  space: { ink: '#181831', glow: '#333b68', highlights: ['#a7a5ed', '#9cdef4'], symbols: '✦✧◌☾' },
  sea: { ink: '#10293a', glow: '#205061', highlights: ['#90d8cc', '#83b9e3'], symbols: '≈◌∿·' },
  snow: { ink: '#172c43', glow: '#3e5e78', highlights: ['#aad7ec', '#e9e9ff'], symbols: '❄◇✧·' },
  castle: { ink: '#302333', glow: '#573950', highlights: ['#df9fbd', '#eed18e'], symbols: '✥✦◇❧' },
  adventure: { ink: '#2d2932', glow: '#504757', highlights: ['#e5bf84', '#c4b8ea'], symbols: '✧◆✶·' },
};

const motifs = [
  [/космос|планет|зв[её]зд|ракет|астероид|орбит/iu, 'space'],
  [/снег|ледник|зим[ауы]|снежин|сугроб|льдин/iu, 'snow'],
  [/подвод|водоросл|океан|акул|коралл|осьминог|морск|рыб|мор[еяю]/iu, 'sea'],
  [/оранжер|цветок|цветоч|пропуск в сад|волшебн\p{L}* сад|садов|клумб/iu, 'garden'],
  [/лес|дерев|кост[её]р|светляч|гриб/iu, 'forest'],
  [/замок|дворец|дракон|рыцар|волшебств|принцесс/iu, 'castle'],
] as const;

function hashIdea(text: string) {
  let hash = 2166136261;
  for (const char of text) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return hash >>> 0;
}

export function GameOrnaments({ themeId, identity, story }: {
  themeId?: string | null;
  identity: string;
  story: string;
}) {
  const motif = themeId && Object.hasOwn(designs, themeId)
    ? themeId as keyof typeof designs
    : motifs.find(([pattern]) => pattern.test(story))?.[1] ?? 'adventure';
  const { ink, glow, highlights, symbols } = designs[motif];
  const seed = hashIdea(identity + story);

  return (
    <div className="game-ornaments" data-motif={motif} aria-hidden="true" style={{
      '--ornament-ink': ink,
      '--ornament-glow': glow,
      '--ornament-accent': highlights[seed % highlights.length],
      '--ornament-detail': highlights[(seed + 1) % highlights.length],
    } as CSSProperties}>
      {['first', 'second'].map((panel) => (
        <div key={panel} className="game-ornament-panel">
          {Array.from({ length: 14 }, (_, index) => {
            const variation = hashIdea(`${seed}/${panel}/${index}`);
            return <span key={index} style={{
              '--motif-left': `${10 + variation % 80}%`,
              '--motif-top': `${3 + index * 6.7 + ((variation >>> 8) % 4)}%`,
              '--motif-size': `${1.05 + ((variation >>> 13) % 20) / 10}rem`,
              '--motif-turn': `${((variation >>> 19) % 72) - 36}deg`,
            } as CSSProperties}>{symbols[(variation >>> 5) % symbols.length]}</span>;
          })}
        </div>
      ))}
    </div>
  );
}
