// Row-major positions on a 7 × 7 cross. A move stores only [from, to].
export const x = (p) => p % 7
export const y = (p) => Math.floor(p / 7)
export const holes = Array.from({ length: 49 }, (_, i) => i).filter(
  (p) => Math.abs(x(p) - 3) <= 1 || Math.abs(y(p) - 3) <= 1,
)
export const start = new Set(holes.filter((p) => p !== 24))

export function jump(board, from, to) {
  const over = (from + to) / 2
  if (
    !board.has(from) ||
    !holes.includes(to) ||
    board.has(to) ||
    !board.has(over) ||
    Math.hypot(x(from) - x(to), y(from) - y(to)) !== 2
  )
    return null
  const next = new Set(board)
  next.delete(from)
  next.delete(over)
  next.add(to)
  return next
}

export function destinations(board, from) {
  return [from - 14, from + 2, from + 14, from - 2].filter((to) =>
    jump(board, from, to),
  )
}

export function historyOf(moves) {
  const history = [start]
  if (!Array.isArray(moves)) return history
  for (const move of moves) {
    if (!Array.isArray(move)) break
    const next = jump(history.at(-1), move[0], move[1])
    if (!next) break
    history.push(next)
  }
  return history
}

// Match two runs of jumps in chronological order. A tighter repeat is
// easier to follow, but first avoid holes that another pinball will land on.
function repeatedJumps(captures, length, axisOnly = false) {
  const run = []
  let best = []
  let fewestRevisits = Infinity
  let shortest = Infinity

  function search(start, revisits, gaps) {
    if (revisits > fewestRevisits) return
    if (revisits === fewestRevisits && gaps >= shortest) return
    const n = run.length
    if (n === length * 2) {
      best = run.slice()
      fewestRevisits = revisits
      shortest = gaps
      return
    }
    const match = run[n - length]
    const remaining = length * 2 - n
    for (let i = start; i <= captures.length - remaining; i++) {
      const move = captures[i]
      if (
        match &&
        move.direction !== match.direction &&
        !(axisOnly && move.direction === -match.direction)
      )
        continue
      if (run.some((m) => m.hole === move.hole)) continue
      const gap = n % length ? move.index - run[n - 1].index - 1 : 0
      run.push(move)
      search(i + 1, revisits + (move.revisited ? 1 : 0), gaps + gap)
      run.pop()
    }
  }

  search(0, 0, 0)
  return best
}

export function replayLetters(moves, word) {
  if (moves.length !== start.size - 1) return []
  const winner = moves.at(-1)[1]
  const captures = moves
    .map(([from, to], index) => {
      const hole = (from + to) / 2
      const revisited = moves.slice(index + 1).some(([, dest]) => dest === hole)
      return { index, hole, direction: to - from, revisited }
    })
    .filter(({ hole }) => hole !== winner)

  let pair = repeatedJumps(captures, word.length)
  // If there's no exact repeat, match the same horizontal/vertical order.
  if (!pair.length) pair = repeatedJumps(captures, word.length, true)
  return pair.map(({ index, hole, direction }, i) => ({
    index,
    hole,
    direction,
    letter: word[i % word.length],
  }))
}
