// A prefix tree lets us walk a row or column with the rack instead of trying
// every dictionary entry at every square. Build it once for both players.
export function moveFinder(words, size, score) {
  const root = {}
  for (const word of words) {
    let node = root
    for (const ch of word) node = node[ch] ??= {}
    node.word = word
  }

  const offset = (p, step) => (step === 1 ? p % size : Math.floor(p / size))
  const squares = Array.from({ length: size * size }, (_, p) => p)

  // null means no cross word. An empty array means no tile on this rack fits.
  function crossing(board, p, step, letters) {
    if (board.has(p)) return null
    const n = offset(p, step)
    let before = '',
      after = ''
    for (let i = 1; i <= n && board.has(p - i * step); i++)
      before = board.get(p - i * step) + before
    for (let i = 1; i < size - n && board.has(p + i * step); i++)
      after += board.get(p + i * step)
    if (!before && !after) return null
    return letters.filter((ch) => words.has(before + ch + after))
  }

  return function localMoves(board, rack) {
    const options = []
    const hand = {}
    for (const ch of rack) hand[ch] = (hand[ch] ?? 0) + 1
    const letters = Object.keys(hand)
    const draft = new Map()
    for (const step of [1, size]) {
      const cross = squares.map((p) => crossing(board, p, size / step, letters))
      function extend(p, remaining, node, connected) {
        const fixed = remaining && board.get(p)
        if (node.word && draft.size && connected && !fixed) {
          // A single tile making two words is scored once, across first.
          if (step === 1 || draft.size > 1 || !cross[draft.keys().next().value])
            options.push(score(board, new Map(draft)))
        }
        if (!remaining) return
        if (fixed) {
          if (node[fixed]) extend(p + step, remaining - 1, node[fixed], true)
        } else if (draft.size < rack.length) {
          for (const ch of cross[p] ?? letters) {
            if (!hand[ch] || !node[ch]) continue
            hand[ch]--
            draft.set(p, ch)
            extend(p + step, remaining - 1, node[ch], connected || !!cross[p])
            draft.delete(p)
            hand[ch]++
          }
        }
      }
      for (const p of squares) {
        const n = offset(p, step)
        if (n && board.has(p - step)) continue
        extend(p, size - n, root, false)
      }
    }
    return options
  }
}
