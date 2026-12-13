import { useEffect, useRef, useState } from 'react';

export type FoxMood =
  | 'happy'
  | 'cape-stars'
  | 'head-only'
  | 'head-nod'
  | 'ponder'
  | 'flight'
  | 'peek'
  | 'thinking'
  | 'retry'
  | 'celebrate';

type ClipSpec = {
  webp?: string;
  poster: string;
  spring?: 'retry' | 'celebrate';
};

function resolveClip(mood: FoxMood, size: 'hero' | 'mini'): ClipSpec {
  if (size === 'mini') {
    if (mood === 'head-nod') return { webp: 'webp/head-nod.webp', poster: 'static/head-nod.png' };
    if (mood === 'retry') return { poster: 'static/retry-head.png', spring: 'retry' };
    if (mood === 'celebrate') return { poster: 'static/celebrate-head.png', spring: 'celebrate' };
    return { webp: 'webp/head-only.webp', poster: 'static/head-only.png' };
  }

  switch (mood) {
    case 'cape-stars':
      return { webp: 'webp/cape-stars.webp', poster: 'static/cape-stars.png' };
    case 'ponder':
      return { webp: 'webp/ponder.webp', poster: 'static/ponder.png' };
    case 'flight':
    case 'thinking':
      return { webp: 'webp/flight.webp', poster: 'static/flight.png' };
    case 'head-only':
    case 'peek':
      return { webp: 'webp/head-only.webp', poster: 'static/head-only.png' };
    case 'head-nod':
      return { webp: 'webp/head-nod.webp', poster: 'static/head-nod.png' };
    case 'retry':
      return { poster: 'static/retry.png', spring: 'retry' };
    case 'celebrate':
      return { poster: 'static/celebrate.png', spring: 'celebrate' };
    case 'happy':
    default:
      return { webp: 'webp/happy.webp', poster: 'static/happy.png' };
  }
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduced(mq.matches);
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  return reduced;
}

export function FoxMascot({
  mood = 'happy',
  size = 'hero',
  mirror = false,
  preload = [],
  onTap,
}: {
  mood?: FoxMood;
  size?: 'hero' | 'mini';
  mirror?: boolean;
  preload?: FoxMood[];
  onTap?: () => void;
}) {
  const reducedMotion = useReducedMotion();
  const base = `${import.meta.env.BASE_URL}mascot/`;
  const clip = resolveClip(mood, size);
  const src = base + (!reducedMotion && clip.webp ? clip.webp : clip.poster);
  const springClass = !reducedMotion && clip.spring ? ` fox-spring-${clip.spring}` : '';

  useEffect(() => {
    if (reducedMotion || preload.length === 0) return;
    preload.forEach((m) => {
      const spec = resolveClip(m, size);
      if (spec.webp) {
        const img = new Image();
        img.src = base + spec.webp;
      }
    });
  }, [base, preload, reducedMotion, size]);

  return (
    <div
      className={`fox-mascot fox-size-${size}${mirror ? ' fox-mirror' : ''}${springClass}${onTap ? ' fox-interactive' : ''}`}
      onClick={onTap}
      role={onTap ? 'button' : undefined}
      tabIndex={onTap ? 0 : undefined}
      aria-label={onTap ? 'Лисёнок Лёт — нажми, чтобы поздороваться' : undefined}
      onKeyDown={onTap ? (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onTap();
        }
      } : undefined}
    >
      <img
        key={src}
        src={src}
        alt=""
        draggable={false}
        aria-hidden="true"
      />
    </div>
  );
}

export function FoxHeroStage({ onTap }: { onTap?: () => void }) {
  const [showingCape, setShowingCape] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
  }, []);

  function handleTap() {
    setShowingCape(true);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setShowingCape(false);
      timerRef.current = null;
    }, 5200);
    onTap?.();
  }

  return (
    <div className="space-art">
      <i className="orbit orbit-one" aria-hidden="true" />
      <i className="orbit orbit-two" aria-hidden="true" />
      <b className="star star-one" aria-hidden="true">✦</b>
      <b className="star star-two" aria-hidden="true">✦</b>
      <b className="star star-three" aria-hidden="true">✧</b>
      <FoxMascot
        mood={showingCape ? 'cape-stars' : 'happy'}
        size="hero"
        preload={['cape-stars']}
        onTap={handleTap}
      />
    </div>
  );
}

export function ForestThumb() {
  return (
    <div className="forest-art" aria-hidden="true">
      <i className="moon" />
      <i className="hill hill-back" />
      <i className="hill hill-front" />
      <i className="pines" />
      <i className="firefly" />
    </div>
  );
}
