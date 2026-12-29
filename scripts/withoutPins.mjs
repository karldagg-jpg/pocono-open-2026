/** A weekend without its PINs. This repo is public, so no backup may hold one. */
export function withoutPins(event) {
  const { adminPin: _a, scorePin: _s, ...rest } = event;
  return rest;
}
