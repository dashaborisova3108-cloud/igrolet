import { useEffect, useState } from 'react';
import './flying-keyboard.css';

const sequence = ['D', 'A', 'D', 'A'] as const;

type Letter = 'A' | 'D' | 'S';
type Position = { x: number; bottom: number };
type Cue = Position & { id: number; letter: Letter };

const letterShapes: Record<Letter, string> = {
  A: 'M8 84Q3 84 6 77L38 12Q41 6 47 6H53Q59 6 62 12L94 77Q97 84 91 84H75Q70 84 68 79L62 66H38L32 79Q30 84 25 84Z M45 51H55Q59 51 57 47L52 35Q50 31 48 35L43 47Q41 51 45 51Z',
  D: 'M14 13Q14 6 21 6H48C75 6 90 22 90 45S75 84 48 84H21Q14 84 14 77Z M36 24Q33 24 33 27V63Q33 66 36 66H47C62 66 70 58 70 45S62 24 47 24Z',
  S: 'M78 14Q82 17 79 21L72 30Q69 34 65 31C60 27 54 24 47 24C39 24 35 26 35 31C35 44 84 33 84 61C84 77 70 86 48 86C33 86 21 81 13 74Q9 70 12 66L20 57Q23 54 27 57C33 63 42 67 50 67C58 67 63 64 63 60C63 49 14 57 14 32C14 17 27 5 48 5C59 5 70 8 78 14Z',
};

function KeyGlyph({ letter }: { letter: Letter }) {
  return <svg viewBox="0 0 100 90" aria-hidden="true">
    <path d={letterShapes[letter]} fillRule="evenodd" strokeLinejoin="round" />
  </svg>;
}

function randomPosition(): Position {
  return { x: 16 + Math.random() * 68, bottom: 11 + Math.random() * 15 };
}

export function FlyingKeyboardLesson({ crouchAt, crouching, teachMovement = true }: {
  crouchAt?: number; crouching: boolean; teachMovement?: boolean;
}) {
  const [progress, setProgress] = useState(() => ({
    step: 0, lastId: 0, cues: [] as Cue[], invitation: randomPosition(),
  }));
  const complete = progress.step === sequence.length;

  useEffect(() => {
    if (!teachMovement || complete || crouchAt !== undefined) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || event.altKey || event.ctrlKey || event.metaKey ||
        !matchMedia('(pointer: fine)').matches) return;
      if (event.code !== 'KeyA' && event.code !== 'KeyD') return;
      const letter = event.code === 'KeyA' ? 'A' : 'D';
      const random = randomPosition();
      setProgress(state => {
        const expected = sequence[state.step];
        if (!expected) return state;
        if (letter !== expected && (state.step < 2 || state.cues.length > 0)) return state;
        const id = state.lastId + 1;
        const step = letter === expected ? state.step + 1 : state.step;
        const fromInvitation = state.step < 2 && letter === expected;
        const position = fromInvitation ? state.invitation : random;
        return {
          step, lastId: id, invitation: fromInvitation ? random : state.invitation,
          cues: [...state.cues, { id, letter, ...position }],
        };
      });
    }

    // Observe the press before the game consumes it for movement.
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [complete, crouchAt, teachMovement]);

  useEffect(() => {
    if (!crouching || !matchMedia('(pointer: fine)').matches) return;
    const position = randomPosition();
    setProgress(state => {
      const id = state.lastId + 1;
      return { ...state, lastId: id, cues: [...state.cues.slice(0, 1), { id, letter: 'S', ...position }] };
    });
  }, [crouching]);

  const [cue] = progress.cues;
  const inviteCrouch = crouchAt !== undefined && !crouching;
  const inviteMove = teachMovement && crouchAt === undefined && progress.step < 2;
  const invitation = cue ? undefined : inviteCrouch ? 'S' : inviteMove ? sequence[progress.step] : undefined;
  const invitationPosition = inviteCrouch ? { x: crouchAt, bottom: 18 } : progress.invitation;
  return <div className="flying-keyboard-lesson">
    {invitation && <>
      <span className="hint-text-readable" role="status">
        {invitation === 'S' ? 'Нажми S, чтобы пригнуться' : `Нажми ${invitation}, чтобы идти ${invitation === 'A' ? 'влево' : 'вправо'}`}
      </span>
      <kbd key={invitation} className="flying-keyboard-invitation" data-letter={invitation} aria-hidden="true"
        style={{ left: `${invitationPosition.x}%`, bottom: `${invitationPosition.bottom}%` }}>
        <KeyGlyph letter={invitation} />
      </kbd>
    </>}
    {cue && <kbd key={cue.id}
      className="flying-keyboard-letter" data-letter={cue.letter} aria-hidden="true"
      style={{ left: `${cue.x}%`, bottom: `${cue.bottom}%` }}
      onAnimationEnd={() => setProgress(state => {
        const remaining = state.cues.slice(1);
        return { ...state, cues: crouchAt === undefined ? remaining : remaining.filter(item => item.letter === 'S') };
      })}>
      <KeyGlyph letter={cue.letter} />
    </kbd>}
  </div>;
}
