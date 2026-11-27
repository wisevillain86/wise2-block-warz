export function publicBoard(b, own, blackout) {
  if (!b) return null;
  const { grid, score, alive, id, cells, x, y, lines = 0, combo = 0 } = b;
  return {
    grid,
    score,
    alive,
    id,
    cells,
    x,
    y,
    lines,
    combo,
    held: own ? b.held : null,
    next: own && !blackout ? (b.bag.at(-1) ?? null) : null,
  };
}
