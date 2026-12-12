import { useEffect, useId, useRef } from 'react';

export type FoxMood = 'happy' | 'peek' | 'thinking' | 'retry' | 'celebrate';

type Spring = { val: number; vel: number; target: number; k: number; d: number };

function makeSpring(val: number, k = 0.13, d = 0.75): Spring {
  return { val, vel: 0, target: val, k, d };
}

function stepSpring(s: Spring): number {
  s.vel = (s.vel + (s.target - s.val) * s.k) * s.d;
  s.val += s.vel;
  return s.val;
}

export function FoxMascot({
  mood = 'happy',
  size = 'hero',
  onTap,
}: {
  mood?: FoxMood;
  size?: 'hero' | 'mini';
  onTap?: () => void;
}) {
  const uid = useId().replace(/:/g, '');
  const moodRef = useRef<FoxMood>(mood);
  moodRef.current = mood;

  const wrapRef = useRef<HTMLDivElement>(null);
  const rigBodyRef = useRef<SVGGElement>(null);
  const shadowRef = useRef<SVGEllipseElement>(null);
  const headRef = useRef<SVGGElement>(null);
  const earLRef = useRef<SVGGElement>(null);
  const earRRef = useRef<SVGGElement>(null);
  const gogglesRef = useRef<SVGGElement>(null);
  const eyesNormalRef = useRef<SVGGElement>(null);
  const eyesHappyRef = useRef<SVGGElement>(null);
  const pupilsRef = useRef<SVGGElement>(null);
  const mouthSmileRef = useRef<SVGPathElement>(null);
  const mouthCelebrateRef = useRef<SVGPathElement>(null);
  const mouthRetryRef = useRef<SVGPathElement>(null);
  const capeInnerRef = useRef<SVGPathElement>(null);
  const capeClipRef = useRef<SVGPathElement>(null);
  const capeOuterLRef = useRef<SVGPathElement>(null);
  const capeOuterRRef = useRef<SVGPathElement>(null);
  const capeFoldRef = useRef<SVGPathElement>(null);
  const tailPathRef = useRef<SVGPathElement>(null);
  const tailGlowRef = useRef<SVGEllipseElement>(null);
  const armLPathRef = useRef<SVGPathElement>(null);
  const pawLRef = useRef<SVGCircleElement>(null);
  const armRPathRef = useRef<SVGPathElement>(null);
  const pawRRef = useRef<SVGCircleElement>(null);
  const legLPathRef = useRef<SVGPathElement>(null);
  const kneeLRef = useRef<SVGCircleElement>(null);
  const bootLRef = useRef<SVGGElement>(null);
  const legRPathRef = useRef<SVGPathElement>(null);
  const kneeRRef = useRef<SVGCircleElement>(null);
  const bootRRef = useRef<SVGGElement>(null);

  const pointerRef = useRef({ active: false, x: 0, y: 0 });
  const tapStateRef = useRef({ boost: 0, grinUntil: 0, impulse: false });

  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const sp = {
      bodyY: makeSpring(0, 0.12, 0.74),
      bodyRot: makeSpring(0, 0.11, 0.76),
      headRot: makeSpring(0, 0.13, 0.74),
      earLRot: makeSpring(0, 0.15, 0.7),
      earRRot: makeSpring(0, 0.15, 0.7),
      capeSpread: makeSpring(0.15, 0.12, 0.76),
      gogglesOp: makeSpring(0, 0.16, 0.75),
      lhx: makeSpring(82, 0.14, 0.75),
      lhy: makeSpring(164, 0.14, 0.75),
      rhx: makeSpring(158, 0.14, 0.75),
      rhy: makeSpring(164, 0.14, 0.75),
      lfx: makeSpring(107, 0.15, 0.75),
      lfy: makeSpring(194, 0.15, 0.75),
      rfx: makeSpring(133, 0.15, 0.75),
      rfy: makeSpring(194, 0.15, 0.75),
      lookX: makeSpring(0, 0.18, 0.75),
      lookY: makeSpring(0, 0.18, 0.75),
      tailSway: makeSpring(0, 0.1, 0.78),
    };

    function updateCape(t: number, spread: number, sway: number) {
      const waveL = Math.sin(t * 3.1) * (4 + spread * 3) + sway * 1.4;
      const waveR = Math.cos(t * 3.1 + 0.7) * (4 + spread * 3) + sway * 1.4;
      const wL = 62 - spread * 14 + waveL;
      const wR = 178 + spread * 14 + waveR;
      const bY = 196 + Math.sin(t * 2.5) * 3 - spread * 6;

      const innerD = `M 92 118 Q ${(wL - 6).toFixed(1)} 162 ${(wL + 10).toFixed(1)} ${(bY - 8).toFixed(1)} Q 120 ${(bY + 14).toFixed(1)} ${(wR - 10).toFixed(1)} ${(bY - 8).toFixed(1)} Q ${(wR + 6).toFixed(1)} 162 148 118 Z`;
      capeInnerRef.current?.setAttribute('d', innerD);
      capeClipRef.current?.setAttribute('d', innerD);

      const outerLD = `M 95 112 C 74 128 ${wL.toFixed(1)} 150 ${(wL + 2).toFixed(1)} ${(bY - 26).toFixed(1)} C ${(wL + 22).toFixed(1)} ${(bY - 34).toFixed(1)} 95 148 106 130 Z`;
      const outerRD = `M 145 112 C 166 128 ${wR.toFixed(1)} 150 ${(wR - 2).toFixed(1)} ${(bY - 26).toFixed(1)} C ${(wR - 22).toFixed(1)} ${(bY - 34).toFixed(1)} 145 148 134 130 Z`;
      capeOuterLRef.current?.setAttribute('d', outerLD);
      capeOuterRRef.current?.setAttribute('d', outerRD);
      capeFoldRef.current?.setAttribute('d', `M 140 120 Q ${(wR - 14).toFixed(1)} 146 ${(wR - 8).toFixed(1)} ${(bY - 30).toFixed(1)}`);
    }

    function updateTail(sway: number) {
      const tx = 132 + sway * 1.5;
      const ty = 222 - Math.abs(sway) * 0.25;
      const d = `M 116 172 C ${(108 + sway * 0.4).toFixed(1)} 196 ${(102 + sway * 0.9).toFixed(1)} 214 ${(tx - 14).toFixed(1)} ${ty.toFixed(1)} C ${(tx + 12).toFixed(1)} ${(ty + 4).toFixed(1)} ${(154 + sway * 0.8).toFixed(1)} 206 ${(134 + sway * 0.3).toFixed(1)} 174 Z`;
      tailPathRef.current?.setAttribute('d', d);
      tailGlowRef.current?.setAttribute('cx', (tx - 2).toFixed(1));
      tailGlowRef.current?.setAttribute('cy', (ty - 7).toFixed(1));
    }

    function setLimb(
      sx: number,
      sy: number,
      ex: number,
      ey: number,
      bendX: number,
      pathEl: SVGPathElement | null,
      endEl: SVGElement | null,
      endIsGroup: boolean,
      rot = 0
    ) {
      const cx = (sx + ex) * 0.5 + bendX;
      const cy = (sy + ey) * 0.5 + 4;
      pathEl?.setAttribute('d', `M ${sx} ${sy} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`);
      if (!endEl) return;
      if (endIsGroup) {
        endEl.setAttribute('transform', `translate(${ex.toFixed(1)}, ${ey.toFixed(1)}) rotate(${rot.toFixed(1)})`);
      } else {
        endEl.setAttribute('cx', ex.toFixed(1));
        endEl.setAttribute('cy', ey.toFixed(1));
      }
    }

    let rafId = 0;

    function frame(now: number) {
      const t = reduced ? 0 : now * 0.001;
      const activeMood = moodRef.current;

      if (tapStateRef.current.impulse) {
        sp.bodyY.vel -= 7;
        tapStateRef.current.impulse = false;
      }
      tapStateRef.current.boost *= 0.88;
      const tapBoost = tapStateRef.current.boost;

      const blinkPhase = t % 4.0;
      const blinking = !reduced && blinkPhase > 3.84 && blinkPhase < 3.97;

      if (activeMood === 'happy') {
        sp.bodyY.target = Math.sin(t * 2.4) * 5 - tapBoost * 18;
        sp.bodyRot.target = Math.sin(t * 1.4) * 2.5;
        sp.headRot.target = Math.sin(t * 2.4 - 0.5) * 2.5;
        sp.earLRot.target = Math.sin(t * 1.1) > 0.93 ? -12 : 0;
        sp.earRRot.target = Math.sin(t * 0.9 + 1.4) > 0.93 ? 12 : 0;
        sp.capeSpread.target = 0.15 + Math.sin(t * 2.4) * 0.15;
        sp.gogglesOp.target = 0;
        sp.lhx.target = 81 + Math.sin(t * 2.2) * 4;
        sp.lhy.target = 165 + Math.cos(t * 2.2) * 4;
        sp.rhx.target = 160 + Math.sin(t * 2.8) * 6;
        sp.rhy.target = 152 + Math.cos(t * 2.8) * 8 - tapBoost * 34;
        sp.lfx.target = 107 + Math.sin(t * 2.4) * 2.5;
        sp.lfy.target = 194 + Math.cos(t * 2.4) * 2.5;
        sp.rfx.target = 133 - Math.sin(t * 2.4) * 2.5;
        sp.rfy.target = 194 - Math.cos(t * 2.4) * 2.5;
        sp.tailSway.target = Math.sin(t * 2.6) * 10;
      } else if (activeMood === 'peek') {
        sp.bodyY.target = -4 + Math.sin(t * 2.4) * 4;
        sp.bodyRot.target = -7;
        sp.headRot.target = -5 + Math.sin(t * 2.4) * 3;
        sp.earLRot.target = -5;
        sp.earRRot.target = 5;
        sp.capeSpread.target = 0.35;
        sp.gogglesOp.target = 0;
        sp.lhx.target = 88;
        sp.lhy.target = 148 + Math.sin(t * 2.6) * 3;
        sp.rhx.target = 168 + Math.sin(t * 4.4) * 8;
        sp.rhy.target = 144 + Math.cos(t * 4.4) * 7;
        sp.lfx.target = 105;
        sp.lfy.target = 195;
        sp.rfx.target = 135;
        sp.rfy.target = 191;
        sp.tailSway.target = Math.sin(t * 4.5) * 13;
      } else if (activeMood === 'thinking') {
        sp.bodyY.target = -14 + Math.sin(t * 5.4) * 7;
        sp.bodyRot.target = -8 + Math.sin(t * 2.7) * 3;
        sp.headRot.target = 4;
        sp.earLRot.target = -16 + Math.sin(t * 9) * 3;
        sp.earRRot.target = 16 + Math.cos(t * 9) * 3;
        sp.capeSpread.target = 1.0 + Math.sin(t * 7) * 0.15;
        sp.gogglesOp.target = 1;
        sp.lhx.target = 66 + Math.sin(t * 6) * 6;
        sp.lhy.target = 152 + Math.cos(t * 6) * 9;
        sp.rhx.target = 174 - Math.sin(t * 6) * 6;
        sp.rhy.target = 148 + Math.sin(t * 6) * 9;
        sp.lfx.target = 103 + Math.sin(t * 7) * 6;
        sp.lfy.target = 196 + Math.cos(t * 7) * 6;
        sp.rfx.target = 137 - Math.sin(t * 7) * 6;
        sp.rfy.target = 196 - Math.cos(t * 7) * 6;
        sp.tailSway.target = Math.sin(t * 8) * 16;
      } else if (activeMood === 'retry') {
        sp.bodyY.target = 3 + Math.sin(t * 2.2) * 3;
        sp.bodyRot.target = 2;
        sp.headRot.target = 7;
        sp.earLRot.target = -34;
        sp.earRRot.target = 34;
        sp.capeSpread.target = -0.15;
        sp.gogglesOp.target = 0;
        sp.lhx.target = 70 + Math.sin(t * 2.2) * 4;
        sp.lhy.target = 152 - Math.abs(Math.sin(t * 2.2)) * 6;
        sp.rhx.target = 170 - Math.sin(t * 2.2) * 4;
        sp.rhy.target = 152 - Math.abs(Math.sin(t * 2.2)) * 6;
        sp.lfx.target = 109;
        sp.lfy.target = 195;
        sp.rfx.target = 131;
        sp.rfy.target = 195;
        sp.tailSway.target = -8 + Math.sin(t * 2) * 3;
      } else if (activeMood === 'celebrate') {
        const hop = Math.abs(Math.sin(t * 5.2));
        sp.bodyY.target = -8 - hop * 18;
        sp.bodyRot.target = Math.sin(t * 5.2) * 5;
        sp.headRot.target = -Math.sin(t * 5.2) * 4;
        sp.earLRot.target = -8;
        sp.earRRot.target = 8;
        sp.capeSpread.target = 0.85 + hop * 0.35;
        sp.gogglesOp.target = 0;
        sp.lhx.target = 70 + Math.sin(t * 10) * 7;
        sp.lhy.target = 110 + Math.cos(t * 10) * 7;
        sp.rhx.target = 170 - Math.sin(t * 10) * 7;
        sp.rhy.target = 110 - Math.cos(t * 10) * 7;
        sp.lfx.target = 102 - hop * 5;
        sp.lfy.target = 193 - hop * 6;
        sp.rfx.target = 138 + hop * 5;
        sp.rfy.target = 193 - hop * 6;
        sp.tailSway.target = Math.sin(t * 11) * 18;
      }

      if (pointerRef.current.active) {
        sp.lookX.target = pointerRef.current.x * 3.2;
        sp.lookY.target = pointerRef.current.y * 2.5;
      } else if (activeMood === 'peek') {
        sp.lookX.target = -2.5;
        sp.lookY.target = 2.2;
      } else {
        sp.lookX.target = Math.sin(t * 0.9) * 1;
        sp.lookY.target = 0;
      }

      const by = reduced ? sp.bodyY.target : stepSpring(sp.bodyY);
      const brot = reduced ? sp.bodyRot.target : stepSpring(sp.bodyRot);
      const hrot = reduced ? sp.headRot.target : stepSpring(sp.headRot);
      const el = reduced ? sp.earLRot.target : stepSpring(sp.earLRot);
      const er = reduced ? sp.earRRot.target : stepSpring(sp.earRRot);
      const cs = reduced ? sp.capeSpread.target : stepSpring(sp.capeSpread);
      const gop = reduced ? sp.gogglesOp.target : stepSpring(sp.gogglesOp);
      const lhx = reduced ? sp.lhx.target : stepSpring(sp.lhx);
      const lhy = reduced ? sp.lhy.target : stepSpring(sp.lhy);
      const rhx = reduced ? sp.rhx.target : stepSpring(sp.rhx);
      const rhy = reduced ? sp.rhy.target : stepSpring(sp.rhy);
      const lfx = reduced ? sp.lfx.target : stepSpring(sp.lfx);
      const lfy = reduced ? sp.lfy.target : stepSpring(sp.lfy);
      const rfx = reduced ? sp.rfx.target : stepSpring(sp.rfx);
      const rfy = reduced ? sp.rfy.target : stepSpring(sp.rfy);
      const lx = reduced ? sp.lookX.target : stepSpring(sp.lookX);
      const ly = reduced ? sp.lookY.target : stepSpring(sp.lookY);
      const ts = reduced ? sp.tailSway.target : stepSpring(sp.tailSway);

      rigBodyRef.current?.setAttribute('transform', `translate(0, ${by.toFixed(2)}) rotate(${brot.toFixed(2)}, 120, 140)`);
      const shadowScale = Math.max(0.55, 1 + by * 0.015);
      shadowRef.current?.setAttribute('transform', `translate(120, 228) scale(${shadowScale.toFixed(2)}, 1) translate(-120, -228)`);
      shadowRef.current?.setAttribute('fill-opacity', (0.24 * shadowScale).toFixed(2));

      headRef.current?.setAttribute('transform', `rotate(${hrot.toFixed(2)}, 120, 114)`);
      earLRef.current?.setAttribute('transform', `rotate(${el.toFixed(2)}, 105, 62)`);
      earRRef.current?.setAttribute('transform', `rotate(${er.toFixed(2)}, 135, 62)`);

      gogglesRef.current?.setAttribute('opacity', Math.max(0, Math.min(1, gop)).toFixed(2));
      gogglesRef.current?.setAttribute('transform', `translate(0, ${((1 - gop) * -18).toFixed(2)})`);

      const showHappy = activeMood === 'celebrate' || now < tapStateRef.current.grinUntil;
      if (eyesNormalRef.current) eyesNormalRef.current.style.display = showHappy ? 'none' : '';
      if (eyesHappyRef.current) eyesHappyRef.current.style.display = showHappy ? '' : 'none';
      if (!showHappy) {
        const sy = blinking ? 0.1 : 1;
        eyesNormalRef.current?.setAttribute('transform', `translate(120, 86) scale(1, ${sy}) translate(-120, -86)`);
        pupilsRef.current?.setAttribute('transform', `translate(${lx.toFixed(2)}, ${ly.toFixed(2)})`);
      }
      if (mouthSmileRef.current) mouthSmileRef.current.style.display = !showHappy && activeMood !== 'retry' ? '' : 'none';
      if (mouthCelebrateRef.current) mouthCelebrateRef.current.style.display = showHappy ? '' : 'none';
      if (mouthRetryRef.current) mouthRetryRef.current.style.display = !showHappy && activeMood === 'retry' ? '' : 'none';

      setLimb(104, 134, lhx, lhy, -8, armLPathRef.current, pawLRef.current, false);
      setLimb(136, 134, rhx, rhy, 8, armRPathRef.current, pawRRef.current, false);
      setLimb(111, 158, lfx, lfy, -3, legLPathRef.current, bootLRef.current, true, (lfx - 107) * 1.8);
      setLimb(129, 158, rfx, rfy, 3, legRPathRef.current, bootRRef.current, true, (rfx - 133) * 1.8);
      kneeLRef.current?.setAttribute('cx', ((111 + lfx) * 0.5 - 1).toFixed(1));
      kneeLRef.current?.setAttribute('cy', ((158 + lfy) * 0.5 + 3).toFixed(1));
      kneeRRef.current?.setAttribute('cx', ((129 + rfx) * 0.5 + 1).toFixed(1));
      kneeRRef.current?.setAttribute('cy', ((158 + rfy) * 0.5 + 3).toFixed(1));

      updateCape(t, cs, brot);
      updateTail(ts);

      if (!reduced) {
        rafId = requestAnimationFrame(frame);
      }
    }

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [mood]);

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    pointerRef.current.active = true;
    pointerRef.current.x = Math.max(-1, Math.min(1, (e.clientX - (rect.left + rect.width / 2)) / 100));
    pointerRef.current.y = Math.max(-1, Math.min(1, (e.clientY - (rect.top + rect.height / 2)) / 100));
  }

  function handleClick() {
    tapStateRef.current.boost = 1;
    tapStateRef.current.impulse = true;
    tapStateRef.current.grinUntil = performance.now() + 750;
    onTap?.();
  }

  return (
    <div
      ref={wrapRef}
      className={`fox-mascot fox-size-${size}${onTap ? ' fox-interactive' : ''}`}
      onPointerMove={handlePointerMove}
      onPointerLeave={() => { pointerRef.current.active = false; }}
      onClick={handleClick}
      role={onTap ? 'button' : undefined}
      tabIndex={onTap ? 0 : undefined}
      aria-label={onTap ? 'Лисёнок Лёт — нажми, чтобы поздороваться' : undefined}
      onKeyDown={onTap ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleClick(); } } : undefined}
    >
      <svg
        viewBox={size === 'mini' ? '62 24 116 112' : '0 0 240 240'}
        fill="none"
        aria-hidden="true"
        style={size === 'mini' ? { overflow: 'hidden', borderRadius: '18px' } : undefined}
      >
        <defs>
          <linearGradient id={`capeIn-${uid}`} x1="120" y1="110" x2="120" y2="205" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#6b2e8a" />
            <stop offset="65%" stopColor="#48216c" />
            <stop offset="100%" stopColor="#2c144a" />
          </linearGradient>
          <linearGradient id={`capeOut-${uid}`} x1="70" y1="100" x2="175" y2="175" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#311b47" />
            <stop offset="55%" stopColor="#221233" />
            <stop offset="100%" stopColor="#170b24" />
          </linearGradient>
          <linearGradient id={`headGrad-${uid}`} x1="120" y1="45" x2="120" y2="120" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ff8d3b" />
            <stop offset="100%" stopColor="#f76a26" />
          </linearGradient>
          <linearGradient id={`tailGrad-${uid}`} x1="120" y1="168" x2="120" y2="225" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#9e2d5c" />
            <stop offset="40%" stopColor="#f05a28" />
            <stop offset="100%" stopColor="#ff9947" />
          </linearGradient>
          <clipPath id={`capeClip-${uid}`}>
            <path ref={capeClipRef} />
          </clipPath>
        </defs>

        <ellipse ref={shadowRef} cx="120" cy="228" rx="34" ry="6" fill="#1b122b" fillOpacity="0.22" />

        <g ref={rigBodyRef}>
          <path ref={capeInnerRef} fill={`url(#capeIn-${uid})`} />

          <g clipPath={`url(#capeClip-${uid})`}>
            <circle cx="80" cy="158" r="2.2" fill="#d2f577" />
            <circle cx="91" cy="176" r="1.8" fill="#ffe9b8" />
            <circle cx="74" cy="172" r="1.4" fill="#dff1ff" />
            <circle cx="152" cy="156" r="2.3" fill="#d2f577" />
            <circle cx="163" cy="173" r="1.7" fill="#ffe9b8" />
            <circle cx="144" cy="182" r="2" fill="#dff1ff" />
            <circle cx="106" cy="188" r="1.7" fill="#d2f577" />
            <circle cx="132" cy="190" r="1.5" fill="#fff3c4" />
            <path d="M84 166 l2 4 l4 2 l-4 2 l-2 4 l-2-4 l-4-2 l4-2 z" fill="#d2f577" opacity="0.9" />
            <path d="M156 164 l2 4 l4 2 l-4 2 l-2 4 l-2-4 l-4-2 l4-2 z" fill="#fff0c2" opacity="0.9" />
          </g>

          <path ref={tailPathRef} fill={`url(#tailGrad-${uid})`} />
          <ellipse ref={tailGlowRef} cx="128" cy="214" rx="13" ry="10" fill="#ffb65c" opacity="0.5" />

          <g>
            <path d="M100 124 L140 124 L142 152 L98 152 Z" fill="#8b2970" />
            <path d="M100 144 L140 144 L138 164 L102 164 Z" fill="#ff7d2e" />

            <g>
              <path ref={legLPathRef} fill="none" stroke="#ff7d2e" strokeWidth="11.5" strokeLinecap="round" />
              <circle ref={kneeLRef} r="4.5" fill="#f04a5a" opacity="0.55" />
              <g ref={bootLRef}>
                <path d="M-7.5 -4 L7.5 -4 L8.5 13 C8.5 17 -6 18 -8.5 14 C-10 10 -7.5 4 -7.5 -4 Z" fill="#231233" />
                <path d="M-6.5 0 L6.5 0" stroke="#ffe7bd" strokeWidth="2.8" strokeLinecap="round" />
              </g>
            </g>
            <g>
              <path ref={legRPathRef} fill="none" stroke="#ff7d2e" strokeWidth="11.5" strokeLinecap="round" />
              <circle ref={kneeRRef} r="4.5" fill="#f04a5a" opacity="0.55" />
              <g ref={bootRRef}>
                <path d="M-7.5 -4 L7.5 -4 L8.5 13 C8.5 17 -6 18 -8.5 14 C-10 10 -7.5 4 -7.5 -4 Z" fill="#231233" />
                <path d="M-6.5 0 L6.5 0" stroke="#ffe7bd" strokeWidth="2.8" strokeLinecap="round" />
              </g>
            </g>
          </g>

          <g>
            <path ref={armLPathRef} fill="none" stroke="#ff7d2e" strokeWidth="9.5" strokeLinecap="round" />
            <circle ref={pawLRef} r="5.6" fill="#ffbd69" />
          </g>
          <g>
            <path ref={armRPathRef} fill="none" stroke="#ff7d2e" strokeWidth="9.5" strokeLinecap="round" />
            <circle ref={pawRRef} r="5.6" fill="#ffbd69" />
          </g>

          <path ref={capeOuterLRef} fill={`url(#capeOut-${uid})`} />
          <path ref={capeOuterRRef} fill={`url(#capeOut-${uid})`} />
          <path ref={capeFoldRef} fill="none" stroke="#462866" strokeWidth="3" strokeLinecap="round" opacity="0.8" />
          <path d="M90 107 Q120 124 150 107 L157 122 Q120 138 83 122 Z" fill="#29163d" />
          <path d="M120 116 L122.5 121.5 L128 124 L122.5 126.5 L120 132 L117.5 126.5 L112 124 L117.5 121.5 Z" fill="#d2f577" />

          <g ref={headRef}>
            <g ref={earLRef}>
              <path d="M89 68 C87 48 91 34 99 32 C106 33 111 48 113 64 Z" fill="#ff7d2e" />
              <path d="M95 61 C94 48 97 39 100 37 C103 39 106 49 107 59 Z" fill="#ffd9a8" />
            </g>
            <g ref={earRRef}>
              <path d="M127 64 C129 48 134 33 141 32 C149 34 153 48 151 68 Z" fill="#ff7d2e" />
              <path d="M133 59 C134 49 137 39 140 37 C143 39 146 48 145 61 Z" fill="#ffd9a8" />
            </g>

            <path
              d="M84 68 C90 48 150 48 156 68 L168 94 C166 112 146 123 120 123 C94 123 74 112 72 94 Z"
              fill={`url(#headGrad-${uid})`}
            />
            <path
              d="M72 95 C83 88 99 95 110 108 Q120 112 130 108 C141 95 157 88 168 95 C163 113 145 123 120 123 C95 123 77 113 72 95 Z"
              fill="#fff4e0"
            />
            <ellipse cx="87" cy="105" rx="6" ry="3.5" fill="#ff7b6b" opacity="0.45" />
            <ellipse cx="153" cy="105" rx="6" ry="3.5" fill="#ff7b6b" opacity="0.45" />

            <g ref={eyesNormalRef}>
              <circle cx="101" cy="86" r="12.5" fill="#ffffff" />
              <circle cx="139" cy="86" r="12.5" fill="#ffffff" />
              <g ref={pupilsRef}>
                <circle cx="102" cy="86.5" r="7.5" fill="#231026" />
                <circle cx="99.5" cy="83.2" r="2.7" fill="#ffffff" />
                <circle cx="138" cy="86.5" r="7.5" fill="#231026" />
                <circle cx="135.5" cy="83.2" r="2.7" fill="#ffffff" />
              </g>
            </g>
            <g ref={eyesHappyRef} style={{ display: 'none' }}>
              <path d="M92 88 Q101 77 110 88" stroke="#231026" strokeWidth="4.2" strokeLinecap="round" />
              <path d="M130 88 Q139 77 148 88" stroke="#231026" strokeWidth="4.2" strokeLinecap="round" />
            </g>

            <path d="M113 100 Q120 98 127 100 Q125 107 120 108 Q115 107 113 100 Z" fill="#231026" />
            <ellipse cx="118.5" cy="101.5" rx="2.2" ry="1" fill="#ffffff" opacity="0.55" />

            <path ref={mouthSmileRef} d="M113 113 Q120 118 127 113" stroke="#231026" strokeWidth="2.8" strokeLinecap="round" />
            <path ref={mouthCelebrateRef} style={{ display: 'none' }} d="M111 112 Q120 123 129 112 Z" fill="#e63776" />
            <path ref={mouthRetryRef} style={{ display: 'none' }} d="M114 116 Q120 112 126 116" stroke="#231026" strokeWidth="2.8" strokeLinecap="round" />

            <g ref={gogglesRef} opacity="0">
              <path d="M84 86 Q120 82 156 86" stroke="#2a1640" strokeWidth="7" strokeLinecap="round" />
              <circle cx="101" cy="86" r="14.5" fill="#e9edf5" />
              <circle cx="101" cy="86" r="10.5" fill="#d2f577" />
              <line x1="95" y1="81" x2="101" y2="78" stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" />
              <circle cx="139" cy="86" r="14.5" fill="#e9edf5" />
              <circle cx="139" cy="86" r="10.5" fill="#d2f577" />
              <line x1="133" y1="81" x2="139" y2="78" stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" />
            </g>
          </g>
        </g>
      </svg>
    </div>
  );
}

export function FoxHeroStage({ onTap }: { onTap?: () => void }) {
  return (
    <div className="space-art">
      <i className="orbit orbit-one" aria-hidden="true" />
      <i className="orbit orbit-two" aria-hidden="true" />
      <b className="star star-one" aria-hidden="true">✦</b>
      <b className="star star-two" aria-hidden="true">✦</b>
      <b className="star star-three" aria-hidden="true">✧</b>
      <FoxMascot mood="happy" size="hero" onTap={onTap} />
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
