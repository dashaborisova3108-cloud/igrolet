// Inspectable containers and jump surfaces share the scene's palette and material.
const structures = {
  reef: { shape: 'M6 17Q18 7 28 9L46 13 61 5 80 7 94 13 113 10 143 17 141 31 130 40H10Z',
    details: 'M22 18l8 13m11-15 6 16m15-20 1 17m19-15-2 16m16-13-5 15m24-13-6 13' },
  ice: { shape: 'M4 13L20 6 126 7 146 12 141 25 128 38 100 34 85 42 23 35 9 29Z',
    details: 'M26 11 43 23 37 31m30-19 9 10 18 2m30-10-12 17' },
  forest: { shape: 'M4 21Q14 8 41 8H122Q139 11 145 22L135 37H15Z',
    details: 'M16 20Q43 10 66 23T125 18M31 30Q64 18 92 32' },
  mountains: { shape: 'M5 18L23 10 42 8 67 11 96 5 122 9 146 18 139 30 117 39 22 36 11 29Z',
    details: 'M26 22l13 7 16-2m24-10 15 13 15-2m20-5-7 9' },
  desert: { shape: 'M4 19Q20 9 43 9L109 8Q134 11 146 18L138 32Q102 42 25 37L10 30Z',
    details: 'M20 22Q64 15 132 22M23 29Q87 24 126 28' },
  city: { shape: 'M4 11H146V24L135 39H15L4 24Z',
    details: 'M12 17H138M27 21v11m28-11v11m40-11v11m28-11v11' },
  orbit: { shape: 'M4 18L18 9H43L54 5H116L146 15 140 31 119 40H18Z',
    details: 'M21 18h108M31 24v8m25-8 9 7h20m19-8v10m19-11 12 5' },
};

export function surfaceArt({scenery, sky, horizon, ground}, inspectable = false) {
  const {shape, details} = structures[scenery];
  const trim = `<path d="${details}" stroke="${horizon}" opacity=".55" fill="none" stroke-width="2" stroke-linecap="round"/>`;
  const lock = inspectable ? `<rect x="67" y="16" width="16" height="12" rx="4" fill="${horizon}" stroke="${sky}" stroke-width="2"/><circle cx="75" cy="22" r="2" fill="${ground}"/>` : '';
  return `<path d="${shape}" fill="${ground}" stroke="${sky}" stroke-width="3" stroke-linejoin="round"/>
    <path d="${shape}" fill="none" stroke="${horizon}" opacity=".8" stroke-width="1.6" stroke-linejoin="round"/>
    ${trim}${lock}`;
}
