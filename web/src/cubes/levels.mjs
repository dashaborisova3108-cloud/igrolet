// Stable, versioned procedural layouts. Randomness is from the session seed, not the clock.
export function randomFrom(seed, salt = 0) {
  let n = (seed ^ salt) >>> 0;
  return () => {
    n = (n + 0x6d2b79f5) >>> 0;
    let x = Math.imul(n ^ (n >>> 15), n | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
const between = (r, a, b) => a + (b - a) * r();

export function riverLayout(seed, stage, layout) {
  const r = randomFrom(seed, 0x464f5800 + stage);
  // One log per lane. Keep vertical spacing and jump reach from the tuned prototype.
  const logs = layout.rows.map((y, i) => ({
    i, y, w: layout.widths[i],
    center: 450 + [15,-37,32,-23,18,-34,29][i] + between(r,-32,32),
    band: layout.band * [.95,.87,1,.91,.83,.98,.89][i],
    phase: [.15,.85,-.54,0,-.8,.46,-.39][i] + between(r,-.50,.50),
    side: i % 2 ? -1 : 1,
    rate: layout.rate * [1,.69,.88,1.21,.77,1.12,.96][i] * between(r,.91,1.09),
    curve:i % 3
  }));
  return { logs, keyX: Math.round(between(r,270,630)), chestX: Math.round(between(r,260,640)) };
}

export function mirrorLayout(seed, stage, layout) {
  const r = randomFrom(seed, 0x4c494748 + stage);
  const targets = layout.goals ?? [layout.goal];
  const occupied = [...layout.mirrors, ...targets].map(([x]) => x);
  const shift = Math.floor(between(r, 1 - Math.min(...occupied), 8 - Math.max(...occupied)));
  const reflect = r() < .5;
  const yAt = y => reflect ? 4-y : y;
  const mirrors = layout.mirrors.map(([x,y]) => [x+shift,yAt(y),Number(r() < .5)]);
  return {s:[0,yAt(layout.s[1])],goals:targets.map(([x,y])=>[x+shift,yAt(y)]),mirrors};
}

export function reefLayout(seed, stage, layout) {
  const r = randomFrom(seed, 0x52454546 + stage);
  return {...layout, stones:layout.stones.map(([x,y,good,bad])=>{
    const dx=Math.round(between(r,-12,12));
    if(bad!==undefined && r()<.5) [good,bad]=[bad,good];
    return [x+dx,y,good,bad];
  })};
}
