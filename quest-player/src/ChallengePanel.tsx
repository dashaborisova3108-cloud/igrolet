import { useEffect, useRef, type CSSProperties, type KeyboardEvent } from 'react';
import { symbols, type ChallengeState } from '../../shared/walk/challenges.ts';

const overlay: CSSProperties = {
  position: 'absolute', inset: 0, zIndex: 12, display: 'flex', alignItems: 'center',
  justifyContent: 'center', background: 'rgba(24, 35, 40, .58)', padding: 8,
};
const card: CSSProperties = {
  width: 'min(100%, 350px)', boxSizing: 'border-box', maxHeight: '100%', overflowY: 'auto',
  padding: 'clamp(7px, 2cqh, 14px)', textAlign: 'center', background: '#fffbef',
  color: '#243b36', border: '2px solid #6f9567', borderRadius: 16,
  boxShadow: '0 4px 18px #172f4173',
};
const buttons: CSSProperties = { display: 'flex', gap: 6, justifyContent: 'center', margin: '5px 0' };
const button: CSSProperties = {
  background: '#faf6e9', color: '#273f46', border: '2px solid #61827d', borderRadius: 10,
  minWidth: 44, minHeight: 44, fontSize: 23, cursor: 'pointer',
};
const titles = { sequence: 'Повтори порядок', pairs: 'Найди две пары', lights: 'Зажги три огонька' };
const instructions = {
  sequence: 'Нажимай знаки в том порядке, как показано.',
  pairs: 'Открывай по две карточки. Найди одинаковые знаки.',
  lights: 'Кнопка переключает свой огонёк и соседний справа.',
};
const pattern = ['#d76080', '#3c7f8a', '#b37c1a'];

export function ChallengePanel({ puzzle, press, close }: {
  puzzle: ChallengeState; press: (index: number) => void; close: () => void;
}) {
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    const previous = document.activeElement;
    panel.current?.focus();
    return () => { if (previous instanceof HTMLElement) previous.focus(); };
  }, []);

  function keys(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    } else if (event.key === 'Tab') {
      const focusable = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
      const position = focusable.indexOf(document.activeElement as HTMLButtonElement);
      if (position === -1 || (event.shiftKey ? position === 0 : position === focusable.length - 1)) {
        event.preventDefault();
        (event.shiftKey ? focusable.at(-1) : focusable[0])?.focus();
      }
    }
  }

  return (
    <div style={overlay}>
      <section ref={panel} style={card} tabIndex={-1}
        role="dialog" aria-modal="true" aria-labelledby="walk-puzzle-title" onKeyDown={keys}>
        <strong id="walk-puzzle-title" style={{ fontSize: 19 }}>{titles[puzzle.kind]}</strong>
        <p style={{ margin: '3px 0', fontSize: 14 }}>{instructions[puzzle.kind]}</p>
        {puzzle.kind === 'sequence' && (
          <ol style={{ ...buttons, padding: 0, listStyle: 'none' }} aria-label="Образец порядка">
            {puzzle.order.map((symbol, index) => (
              <li key={index} aria-label={symbols[symbol].name} style={{
                color: index < puzzle.count ? '#246342' : pattern[symbol], fontSize: 23, fontWeight: 700,
                textDecoration: index < puzzle.count ? 'underline' : undefined,
              }}>{symbols[symbol].icon}</li>
            ))}
          </ol>
        )}
        <div style={buttons}>
          {puzzle.kind === 'pairs' ? puzzle.cards.map((symbol, index) => {
            const matched = Boolean(puzzle.matched & (1 << index));
            const shown = matched || puzzle.first === index || puzzle.wrong.includes(index);
            return <button type="button" key={index} onClick={() => press(index)}
              disabled={matched || puzzle.first === index}
              aria-label={`Карточка ${index + 1}${shown ? ': ' + symbols[symbol].name : ''}`}
              style={{ ...button, color: shown ? pattern[symbol] : '#614424', background: matched ? '#dff3af' : '#f8ead2' }}>
              {shown ? symbols[symbol].icon : '?'}
            </button>;
          }) : puzzle.kind === 'lights' ? [0, 1, 2].map((index) => {
            const lit = Boolean(puzzle.mask & (1 << index));
            return <button type="button" key={index} aria-label={`Огонёк ${index + 1}`}
              aria-pressed={lit} onClick={() => press(index)} style={{ ...button, background: lit ? '#fbd75a' : '#e5e9e9' }}>
              {lit ? '☀' : '○'}
            </button>;
          }) : symbols.map((symbol, index) => (
            <button type="button" key={index} aria-label={symbol.name} onClick={() => press(index)}
              style={{ ...button, color: pattern[index] }}>{symbol.icon}</button>
          ))}
        </div>
        <div role="status" style={{ fontSize: 13, minHeight: 15 }}>
          {puzzle.missed ? puzzle.kind === 'pairs' ? 'Пока не пара. Можно попробовать ещё.' : 'Не тот знак. Попробуй с начала.' : ''}
        </div>
        <button type="button" onClick={close} style={{ ...button, minHeight: 38, fontSize: 13 }}>Вернуться в сцену</button>
      </section>
    </div>
  );
}
