import type { WalkState } from '../../shared/walk/walk-game.ts';

const walkingFrames = ['100% 0%', '0% 0%', '0% 100%', '0% 0%'];

export function WalkCharacter({ sheet, neutralFace, joy, name, state, left, bottom }: {
  sheet: string;
  neutralFace?: string;
  joy?: string;
  name: string;
  state: Pick<WalkState, 'grounded' | 'moving' | 'stride' | 'facing' | 'joyRemaining'>;
  left: string;
  bottom: string;
}) {
  const joyful = Boolean(joy && state.joyRemaining > 0);
  const position = !state.grounded ? '100% 100%' : state.moving
    ? walkingFrames[Math.floor(state.stride / 32) % walkingFrames.length]
    : '0% 0%';

  return <div className="bear-avatar" role="img" aria-label={joyful ? `${name} радуется` : name} style={{ left, bottom }}>
    <div className="bear-avatar-pose" style={{ backgroundImage: `url(${joyful ? joy : sheet})`,
      backgroundSize: joyful ? 'contain' : undefined, backgroundPosition: joyful ? 'center bottom' : position,
      scale: `${state.facing} 1` }}>
      {!joyful && neutralFace && <span className="bear-avatar-neutral-face" aria-hidden="true"
        style={{ backgroundImage: `url(${neutralFace})`, backgroundPosition: position }} />}
    </div>
  </div>;
}
