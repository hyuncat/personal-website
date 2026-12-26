// Squares are numbered from A1 in reading order.
export const size = 15
export const tray = size * size
export const points = Object.fromEntries(
  [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((letter, i) => [
    letter,
    [
      1, 4, 3, 2, 1, 4, 4, 3, 1, 10, 6, 2, 3, 1, 1, 3, 10, 1, 1, 1, 2, 6, 5, 8,
      4, 10,
    ][i],
  ]),
)
export const square = (name) =>
  (Number(name.slice(1)) - 1) * size + name.charCodeAt(0) - 65
export const nameOf = (pos) =>
  String.fromCharCode(65 + (pos % size)) + (Math.floor(pos / size) + 1)

// The centre star has no premium after the opening.
const bonuses = {
  '3L': 'A1 O1 G2 I2 F5 J5 E6 K6 B7 N7 B9 N9 E10 K10 F11 J11 G14 I14 A15 O15',
  '2L': 'H1 E3 K3 D4 L4 C5 M5 H6 A8 F8 J8 O8 H10 C11 M11 D12 L12 E13 K13 H15',
  '2W': 'B2 N2 H4 D8 L8 H12 B14 N14',
  '3W': 'D1 L1 A4 O4 A12 O12 D15 L15',
}
export const premium = new Map(
  Object.entries(bonuses).flatMap(([type, names]) =>
    names.split(' ').map((name) => [square(name), type]),
  ),
)

function line(text, start, step) {
  return [...text].map((letter, i) => [square(start) + i * step, letter])
}

// These three blanks were assigned before the puzzle starts. Their letters
// participate in words, but their value stays zero in every later crossing.
export const blanks = new Set(['E9', 'A4', 'L9'].map(square))
export const valueAt = (p, ch) => (blanks.has(p) ? 0 : points[ch])

// Score a proposed play, counting every new cross and applying a premium
// only to new tiles. A partial or disconnected placement has no score yet.
export function score(board, draft) {
  const cells = [...draft.keys()].sort((a, b) => a - b)
  if (
    !cells.length ||
    cells.length > 7 ||
    cells.some((p) => p < 0 || p >= tray || board.has(p))
  )
    return null
  const step = cells.every(
    (p) => Math.floor(p / size) === Math.floor(cells[0] / size),
  )
    ? 1
    : size
  const letter = (p) => draft.get(p) ?? board.get(p)
  let connected = !board.size && draft.has(square('H8'))
  const words = []
  function read(start, dir) {
    let p = start
    while ((dir === size || p % size) && letter(p - dir)) p -= dir
    let word = '',
      sum = 0,
      factor = 1
    while (letter(p)) {
      const ch = letter(p)
      word += ch
      if (board.has(p)) connected = true
      const bonus = draft.has(p) && premium.get(p)
      sum += valueAt(p, ch) * (bonus === '3L' ? 3 : bonus === '2L' ? 2 : 1)
      if (bonus === '2W') factor *= 2
      if (bonus === '3W') factor *= 3
      if (dir === 1 && (p + 1) % size === 0) break
      p += dir
    }
    if (word.length > 1) words.push({ word, value: sum * factor })
  }
  for (const pos of cells) {
    if ((pos - cells[0]) % step) return null
    read(pos, step === 1 ? size : 1)
  }
  for (let p = cells[0]; p < cells.at(-1); p += step)
    if (!letter(p)) return null
  read(cells[0], step)
  if (!connected || !words.length) return null
  const sweep = cells.length === 7 ? 40 : 0
  return {
    fresh: draft,
    word: words.at(-1).word,
    words,
    total: words.reduce((s, w) => s + w.value, sweep),
  }
}

// Fixed from the first turn. The score calculation never consults these.
export const marks = 'D7 F6 G14 H14 J14 L15 B9 C15'.split(' ').map(square)

export function finished(game) {
  return game.log.length >= game.endAt
}

export function hasWon(game) {
  return finished(game) && game.scores[0] > game.scores[1]
}

const plays = [
  ['GRADINE', 'A7', 1, 'One step in a tier of seats.'],
  ['QI', 'E6', 1, 'Vital energy.'],
  [
    'EPIGONISM',
    'G7',
    size,
    'Imitation of a predecessor, especially in art or literature.',
  ],
  ['JO', 'F11', 1, 'A Scottish term for a sweetheart.'],
  ['STEATITE', 'G14', 1, 'Another name for soapstone.'],
  ['HIN', 'L13', size, 'An ancient Hebrew measure of liquid.'],
  ['RECONDITE', 'B7', size, 'Obscure or understood by very few.'],
  ['KEEF', 'A15', 1, 'A variant spelling of kief.'],
]

// Reconstruct the opening from an empty board, alternating seats from Jeff.
// Keep the history separate from the live scorecard. No seed scores or
// premiums are carried over by hand.
export const starter = new Map()
const startingScores = [0, 0]
export const opening = [
  ['AVE', 'H8', 1],
  ['TUBEROSE', 'J1', size],
  ['AZURITE', 'E1', 1],
  ['APHID', 'D9', 1],
  ['HA', 'F9', size],
  ['RUGOSA', 'J5', 1],
  ['ADO', 'E1', size],
  ['PRO', 'C3', 1],
  ['ORE', 'B10', 1],
  ['AXILLAR', 'O5', size],
  ['EF', 'N9', size],
  ['PAST', 'C3', size],
  ['AVA', 'A4', 1],
  ['NEWEL', 'K9', 1],
  ['BOYOS', 'N1', size],
  ['COGWHEEL', 'L3', size],
].map(([word, start, step], i) => {
  const move = placement(starter, { word, start, step })
  startingScores[i % 2] += move.total
  for (const [p, ch] of move.fresh) starter.set(p, ch)
  return { word, start, step, total: move.total }
})

export function startGame() {
  return {
    board: new Map(starter),
    racks: ['AIRDGEN', 'LSIMYQJ'],
    scores: [...startingScores],
    // A single draw order. The groups show refills on the intended line.
    bag: 'OINPMGS' + 'HK' + 'TIETATE' + 'N' + 'NEDCITE' + 'EF',
    endAt: Infinity,
    log: [],
  }
}

function leave(rack, fresh) {
  for (const ch of fresh.values()) {
    if (!rack.includes(ch)) return null
    rack = rack.replace(ch, '')
  }
  return rack
}

export function commit(game, move) {
  const player = game.log.length % 2
  const keep = leave(game.racks[player], move.fresh)
  if (keep === null) throw Error('Tile missing from rack')
  if (finished(game)) throw Error('Game over')
  const drawn = game.bag.slice(0, move.fresh.size)
  game.racks[player] = keep + drawn
  game.bag = game.bag.slice(drawn.length)
  game.log.push(move)
  // The next two turns belong to the other seat and then the player
  // who drew the last tile. Stop a stalemate after both seats pass twice.
  if (drawn && !game.bag) game.endAt = game.log.length + 2
  if (game.log.length >= 4 && game.log.slice(-4).every((m) => !m.fresh.size))
    game.endAt = game.log.length
  game.scores[player] += move.total
  for (const [pos, ch] of move.fresh) game.board.set(pos, ch)
}

export const moves = plays.map(([word, start, step, definition]) => ({
  word,
  start,
  step,
  definition,
}))
export function placement(board, { word, start, step }) {
  const path = line(word, start, step)
  if (path.some(([pos, ch]) => board.has(pos) && board.get(pos) !== ch))
    return null
  return score(board, new Map(path.filter(([pos]) => !board.has(pos))))
}

// The reply engine searches her favourite words, including the two
// edge extensions available if the usual hooks have been cut off.
const twos =
  'AA AB AD AE AG AH AI AL AM AN AR AS AT AW AX AY BA BE BI BO BY DA DE DO ED EF EH EL EM EN ER ES ET EW EX FA FE GI GO HA HE HI HM HO ID IF IN IS IT JO KA KI LA LI LO MA ME MI MM MO MU MY NA NE NO NU OD OE OF OH OI OK OM ON OP OR OS OW OX OY PA PE PI PO QI RE SH SI SO TA TE TI TO UH UM UN UP US UT WE WO XI XU YA YE YO ZA'
const favourites = (
  twos +
  ' HIN HAJ KEEF JOY JAY JAM JOB JAR JET JIN HAY HAM HAS HIS HER SHE SHY SAY YES YAM HIM SKI SKY KEY KEN ELF FEW FEE FLY FLU LAY MAY MIL SIM SLIM SHIM MYTH SILK MILK AZURITES AXILLARS AXILLARY LAZURITE LAZURITES MAXILLARY'
).split(' ')
// Cache the puzzle's NWL2023 spellings independently of the solution.
// Editing a move or a hint must never make a new spelling legal.
export const known = new Set([
  ...favourites,
  ...'AVE TUBEROSE APHID RUGOSA ADO PRO AVA NEWEL BOYOS COGWHEEL PAVE GRADINE EPIGONES EPIGONISM STEATITE RECONDITE PAST PASTA SPAWN ORE AZURITE AXILLAR NOW READING GRAINED DERAIGN GARDENIA GRADIENT DRAINAGE PIGEONS EPIGONS PINGOES ENTICED TRAIN TREADING ADHERING GRAIN GRADE READ RAIN DINE RIDE RING RAGE AREA AND RED ARE EAR DIG DIE AID AIR END AGE RAN RID DEN DIN NAG GIN GOD EAT TEA DORE HAE GIPONS OPS GAD'.split(
    ' ',
  ),
])
export const pass = { fresh: new Map(), word: 'Pass', words: [], total: 0 }

function replyFits(board, rack, draft) {
  if (!draft.size || draft.size > 3 || leave(rack, draft) === null) return null
  const candidate = score(board, draft)
  return candidate?.words.every((w) => known.has(w.word)) ? candidate : null
}

// Prefer the personal replies along the prepared continuation. Once the
// position differs, defend the open edges and score the best legal fallback.
export function onPlannedLine(game) {
  return game.log.every((m, i) => {
    const expected = moves[i]
    if (!expected || m.word !== expected.word) return false
    return line(expected.word, expected.start, expected.step).every(
      ([p, ch]) => game.board.get(p) === ch,
    )
  })
}

export function opponent(game) {
  const { board, racks, log } = game
  if (onPlannedLine(game)) {
    const play = moves[log.length]
    const move = placement(board, play)
    return { ...move, word: play.word }
  }
  let best = pass
  for (const word of favourites) {
    for (const step of [1, size]) {
      for (let start = 0; start < tray; start++) {
        const offset = step === 1 ? start % size : Math.floor(start / size)
        if (
          offset + word.length > size ||
          (offset && board.has(start - step)) ||
          (offset + word.length < size && board.has(start + step * word.length))
        )
          continue
        const parts = new Map()
        let i = 0
        for (; i < word.length; i++) {
          const pos = start + i * step
          if (board.has(pos)) {
            if (board.get(pos) !== word[i]) break
          } else if (!racks[1].includes(word[i]) || parts.size === 3) break
          else parts.set(pos, word[i])
        }
        if (i !== word.length) continue
        const test = replyFits(board, racks[1], parts)
        if (!test) continue
        if (test.total > best.total) best = { ...test, word }
      }
    }
  }
  return best
}

// A tile's index in the original rack is its identity, even for repeated letters.
// Its position is either a board square or one of the seven slots after the board.
export const homeSlots = () => Array.from({ length: 7 }, (_, i) => tray + i)
export function relocate(slots, from, to) {
  const result = slots.slice()
  const tile = slots.indexOf(from)
  if (tile < 0 || from === to) return result
  const other = slots.indexOf(to)
  if (other >= 0 && to >= tray) {
    // Insert into the rack, sliding neighbours towards the nearest free slot.
    const gap =
      from >= tray
        ? from
        : homeSlots()
            .filter((p) => !slots.includes(p))
            .sort((a, b) => Math.abs(a - to) - Math.abs(b - to))[0]
    const d = Math.sign(gap - to)
    for (let p = to; p !== gap; p += d) {
      const moving = slots.indexOf(p)
      if (moving >= 0) result[moving] = p + d
    }
  } else if (other >= 0) result[other] = from
  result[tile] = to
  return result
}
