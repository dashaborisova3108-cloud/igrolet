import type { CSSProperties, ReactNode } from 'react';
import type { WalkState } from '../../shared/walk/walk-game.ts';
import bearCrouch from './white-bear-crouch.webp';

const walkingFrames = ['100% 0%', '0% 0%', '0% 100%', '0% 0%'];

export function WalkCharacter({ sheet, customSprite, neutralFace, blinkSheet, crouchPose, joy, name, state, crouching = false, lookAt, left, bottom, children }: {
  children?: ReactNode;
  sheet: string;
  customSprite?: string;
  neutralFace?: string;
  blinkSheet?: string;
  crouchPose?: string;
  joy?: string;
  name: string;
  state: Pick<WalkState, 'grounded' | 'moving' | 'stride' | 'facing' | 'joyRemaining'>;
  crouching?: boolean;
  lookAt?: { x: number; y: number };
  left: string;
  bottom: string;
}) {
  const defaultBear = sheet === '/quest-art/white-bear-walk.png';
  const builtInCrouch = crouching && defaultBear && !crouchPose;
  const crouch = builtInCrouch ? bearCrouch : crouching ? crouchPose : undefined;
  const joyful = Boolean(!crouch && joy && state.joyRemaining > 0);
  const idle = state.grounded && !state.moving && !joyful && !crouching;
  const articulated = defaultBear && state.grounded && !joyful && !crouching;
  const attention = articulated ? lookAt : undefined;
  const facing = attention && idle && Math.abs(attention.x) > 8 ? Math.sign(attention.x) : state.facing;
  if (children) return (
    <div className="bear-avatar" role="img" aria-label={state.joyRemaining > 0 ? `${name} радуется` : name}
      style={{ left, bottom }}><div style={{ scale: `${facing} 1` }}>{children}</div></div>
  );
  if (customSprite) return <div className="bear-avatar" role="img" aria-label={name} style={{ left, bottom }}>
    <img className="bear-avatar-custom" src={customSprite} alt="" draggable={false}
      style={{ scale: `${state.facing} 1` }} />
  </div>;
  const headTilt = attention ? Math.max(-7, Math.min(13, 3 - attention.y / 8)) : 3;
  const position = !state.grounded ? '100% 100%' : state.moving
    ? walkingFrames[Math.floor(state.stride / 32) % walkingFrames.length]
    : '0% 0%';
  const frame = { backgroundImage: `url(${sheet})`, backgroundPosition: position };
  const faceDetails = <>
    {!joyful && !crouch && neutralFace && <span className="bear-avatar-neutral-face" aria-hidden="true"
      style={{ backgroundImage: `url(${neutralFace})`, backgroundPosition: position }} />}
    {idle && blinkSheet && <span className="bear-avatar-blink bear-avatar-blink-sheet" aria-hidden="true"
      style={{ backgroundImage: `url(${blinkSheet})` }} />}
    {idle && !blinkSheet && defaultBear && <span className="bear-avatar-blink bear-avatar-eyelids" aria-hidden="true" />}
  </>;

  return <div className="bear-avatar" role="img" aria-label={joyful ? `${name} радуется` : name} style={{ left, bottom }}>
    <div className={`bear-avatar-pose${crouch ? ' bear-avatar-crouch-pose' : crouching ? ' bear-avatar-crouching' : ''}`}
      style={{ backgroundImage: articulated ? undefined : `url(${crouch ?? (joyful ? joy : sheet)})`,
      backgroundSize: builtInCrouch ? '84%' : joyful ? 'contain' : undefined,
      backgroundPosition: builtInCrouch || joyful ? 'center bottom' : crouch ? undefined : position,
      scale: `${facing} 1` }}>
      {articulated ? <>
        <span className="bear-avatar-body" aria-hidden="true" style={frame} />
        <span className="bear-avatar-head" aria-hidden="true" style={{ '--bear-head-tilt': `${headTilt}deg` } as CSSProperties}>
          <span className="bear-avatar-head-sprite" style={frame} />
          {idle && <span className="bear-avatar-ear" style={frame} />}
          {idle && attention && <span className="bear-avatar-gaze" style={{
            '--bear-gaze-x': attention.x * facing < -8 ? '39%' : '65%',
            '--bear-gaze-y': attention.y < -15 ? '68%' : attention.y > 20 ? '39%' : '53%',
          } as CSSProperties} />}
          {faceDetails}
        </span>
      </> : faceDetails}
    </div>
  </div>;
}
