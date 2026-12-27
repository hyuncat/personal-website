// Both boards encode a position as row * columns + column. Keep the actual
// steps so Irina still encounters cameras and stops when she enters a tub.
export function slidePaths(start, columns, { canStep, landing }) {
  const directions = [-columns, 1, columns, -1]
  const queue = [start]
  const paths = new Map([[start, []]])
  for (const p of queue)
    for (const d of directions) {
      const q = p + d
      if (paths.has(q) || !canStep(p, q)) continue
      paths.set(q, [...paths.get(p), q])
      if (!landing?.(q)) queue.push(q)
    }
  paths.delete(start)
  return paths
}

// Follow the free axis during a drag. On release, a near miss can also
// turn a corner that the pointer didn't trace precisely.
export function followSlide({ start, pos, move }, columns, tx, ty, dropping) {
  const x = (p) => p % columns
  const y = (p) => Math.floor(p / columns)
  const path = []
  let fx = 0,
    fy = 0
  while (true) {
    const a = tx - x(pos),
      b = ty - y(pos)
    const horizontal = [Math.sign(a), a, 0],
      vertical = [Math.sign(b) * columns, 0, b]
    const options =
      Math.abs(a) >= Math.abs(b)
        ? [horizontal, vertical]
        : [vertical, horizontal]
    const step = options.find(([d]) => d && move.canStep(pos, pos + d))
    if (!step) break
    if (Math.max(Math.abs(step[1]), Math.abs(step[2])) <= 0.5) {
      fx = step[1]
      fy = step[2]
      break
    }
    pos += step[0]
    path.push(pos)
    if (move.landing?.(pos)) return { path }
  }

  if (
    dropping &&
    Math.max(Math.abs(tx - x(pos)), Math.abs(ty - y(pos))) > 0.5
  ) {
    // Keep a move already made unless another square is closer. The pickup
    // square is a fallback only, and nothing pulls from over a tile away.
    const distance = (p) => Math.hypot(tx - x(p), ty - y(p))
    let best = pos === start ? Infinity : distance(pos)
    let extra = []
    for (const [p, steps] of slidePaths(pos, columns, move)) {
      const d = distance(p)
      if (p !== start && d <= 1 && d < best) {
        best = d
        extra = steps
      }
    }
    path.push(...extra)
  }
  return { path, fx, fy }
}
