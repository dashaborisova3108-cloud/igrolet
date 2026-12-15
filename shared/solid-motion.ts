export type SolidRect = { minX: number; maxX: number; minZ: number; maxZ: number };

export function touchesSolid(x: number, z: number, radius: number, solid: SolidRect) {
  const nearX = Math.max(solid.minX, Math.min(x, solid.maxX));
  const nearZ = Math.max(solid.minZ, Math.min(z, solid.maxZ));
  return (x - nearX) ** 2 + (z - nearZ) ** 2 < radius ** 2;
}

// Small steps prevent a fast character from crossing a thin obstacle between frames.
export function moveAroundSolids(x: number, z: number, dx: number, dz: number, radius: number, solids: readonly SolidRect[]) {
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / Math.max(.04, radius / 2)));
  for (let i = 0; i < steps; i++) {
    const nx = Math.max(-19, Math.min(19, x + dx / steps));
    if (!solids.some(s => touchesSolid(nx, z, radius, s))) x = nx;
    const nz = Math.max(-16, Math.min(16, z + dz / steps));
    if (!solids.some(s => touchesSolid(x, nz, radius, s))) z = nz;
  }
  return { x, z };
}
