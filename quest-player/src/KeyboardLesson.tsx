import { useEffect, useState } from 'react';
import './keyboard-lesson.css';

const sequences = {
  walk: ['A', 'D', 'A', 'D', 'S', 'S'],
  crouch: ['S'],
};

const cuePositions = [26, 39, 52, 65, 78];

export function KeyboardLesson({ action, solved = false }: { action: keyof typeof sequences; solved?: boolean }) {
  const sequence = sequences[action];
  const [progress, setProgress] = useState(() => ({
    step: 0,
    current: Math.floor(Math.random() * cuePositions.length),
    previous: 0,
  }));
  const [hidden, setHidden] = useState(false);
  const complete = solved || progress.step === sequence.length;

  useEffect(() => {
    if (complete) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey ||
        !matchMedia('(pointer: fine)').matches) return;
      if (event.code !== 'KeyA' && event.code !== 'KeyD' && event.code !== 'KeyS') return;
      const shift = 1 + Math.floor(Math.random() * (cuePositions.length - 1));
      setProgress(state => {
        if (state.step >= sequence.length || event.code !== `Key${sequence[state.step]}`) return state;
        return { step: state.step + 1, previous: state.current, current: (state.current + shift) % cuePositions.length };
      });
    }

    // Observe the press before the game consumes it for movement.
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [complete, sequence]);

  if (hidden) return null;
  const letter = sequence[progress.step];
  const confirmed = sequence[progress.step - 1] ?? (solved ? sequence[0] : undefined);
  const nearby = action === 'crouch';
  return <div className="keyboard-lesson">
    {confirmed && <kbd className="keyboard-cue keyboard-cue-confirmed" key={`confirmed-${progress.step}`}
      aria-hidden="true" style={nearby ? undefined : { left: `${cuePositions[progress.previous]}%` }}
      onAnimationEnd={() => { if (complete) setHidden(true); }}>
      {confirmed}
    </kbd>}
    {!complete && <kbd className="keyboard-cue" key={progress.step}
      aria-label={letter === 'S' ? 'Нажми S, чтобы пригнуться' : `Нажми ${letter}, чтобы идти ${letter === 'A' ? 'влево' : 'вправо'}`}
      style={nearby ? undefined : { left: `${cuePositions[progress.current]}%` }}>
      {letter}
    </kbd>}
  </div>;
}
