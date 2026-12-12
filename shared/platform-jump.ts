// The takeoff sets most of the horizontal velocity. A held key can trim the
// landing slightly, but reversing the keys can't turn a running jump around.
export function steerJump(takeoff: number, input: number): number {
  return takeoff * .65 + input * .35;
}
