import { memories } from '../memories.js'
import { moveFinder } from './table-search.js'
import { words } from './table-words.js'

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
export const blanks = new Set(['K5', 'L9', 'B4'].map(square))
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

// Keep the longest connected run when a loose tile is out of place. If two
// runs tie, only their shared tiles are unambiguous. Fixed tiles can bridge gaps.
export function misplacedTiles(board, draft) {
  const runs = []
  for (const start of draft.keys()) {
    for (const step of [1, size]) {
      const run = new Map()
      for (let p = start; p < tray; p += step) {
        if (draft.has(p)) run.set(p, draft.get(p))
        else if (!board.has(p)) break
        if (step === 1 && (p + 1) % size === 0) break
      }
      if (score(board, run)) runs.push(run)
    }
  }
  if (!runs.length) return new Set(draft.keys())
  const longest = Math.max(...runs.map((run) => run.size))
  const best = runs.filter((run) => run.size === longest)
  return new Set(
    [...draft.keys()].filter((p) => best.some((run) => !run.has(p))),
  )
}

// Fixed from the first turn. The score calculation never consults these.
export const marks = 'D7 F6 G14 H14 J14 L15 B9 C15'.split(' ').map(square)
const letters = [...memories[8].answer].sort().join('')
function matchesMarks(board, fresh) {
  return (
    marks
      .map((p) => fresh?.get(p) ?? board.get(p))
      .sort()
      .join('') === letters
  )
}

export function finished(game) {
  return game.log.length >= game.endAt
}

export function hasWon(game) {
  return (
    finished(game) &&
    game.scores[0] > game.scores[1] &&
    matchesMarks(game.board)
  )
}

const plays = [
  ['ERUDITE', 'A7', 1, 'Having deep, wide-ranging knowledge.'],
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
// premiums are carried over by hand. FAD and RAG give ERUDITE two more
// crosses, and AXIALLY leaves no S hook on the triple word at O12.
export const starter = new Map()
const startingScores = [0, 0]
export const opening = [
  ['AVE', 'H8', 1],
  ['TUBEROSE', 'J1', size],
  ['RUGOSA', 'J5', 1],
  ['AXIALLY', 'O5', size],
  ['AZURITE', 'E1', 1],
  ['NEWEL', 'K9', 1],
  ['VOE', 'H4', 1],
  ['APHID', 'D9', 1],
  ['ABAS', 'E1', size],
  ['ORG', 'B10', 1],
  ['FERNS', 'A4', 1],
  ['COGWHEEL', 'L3', size],
  ['COO', 'L3', 1],
  ['FAD', 'A4', size],
  ['RAG', 'D8', size],
  ['HA', 'F9', size],
].map(([word, start, step], i) => {
  const move = placement(starter, { word, start, step })
  startingScores[i % 2] += move.total
  for (const [p, ch] of move.fresh) starter.set(p, ch)
  return { word, start, step, total: move.total }
})

export function startGame() {
  return {
    board: new Map(starter),
    racks: ['IREDUET', 'LSIMYQJ'],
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

// The full set of two-letter words plus extra hooks and puzzle spellings.
const twos =
  'AA AB AD AE AG AH AI AL AM AN AR AS AT AW AX AY BA BE BI BO BY DA DE DO ED EF EH EL EM EN ER ES ET EW EX FA FE GI GO HA HE HI HM HO ID IF IN IS IT JO KA KI LA LI LO MA ME MI MM MO MU MY NA NE NO NU OD OE OF OH OI OK OM ON OP OR OS OW OX OY PA PE PI PO QI RE SH SI SO TA TE TI TO UH UM UN UP US UT WE WO XI XU YA YE YO ZA'
const shortWords = (
  twos +
  ' HIN HAJ KEEF KEEFS JOY JAY JAM JOB JAR JET JIN HAY HAM HAS HIS HER SHE SHY SAY YES YAM HIM SKI SKY KEY KEN ELF FEW FEE FLY FLU LAY MAY MIL SIM SLIM SHIM MYTH SILK MILK AZURITES AXILLARS AXILLARY LAZURITE LAZURITES MAXILLARY'
).split(' ')
// Cache the puzzle's NWL2023 spellings independently of the solution.
// Editing a move or a hint must never make a new spelling legal.
export const known = new Set([
  ...shortWords,
  ...words,
  ...'AVE TUBEROSE APHID RUGOSA ADO PRO AVA NEWEL BOYOS COGWHEEL PAVE GRADINE EPIGONES EPIGONISM STEATITE RECONDITE PAST PASTA SPAWN ORE AZURITE AXILLAR NOW READING GRAINED DERAIGN GARDENIA GRADIENT DRAINAGE PIGEONS EPIGONS PINGOES ENTICED TRAIN TREADING ADHERING GRAIN GRADE READ RAIN DINE RIDE RING RAGE AREA AND RED ARE EAR DIG DIE AID AIR END AGE RAN RID DEN DIN NAG GIN GOD EAT TEA DORE HAE GIPONS OPS GAD'.split(
    ' ',
  ),
])
export const pass = { fresh: new Map(), word: 'Pass', words: [], total: 0 }

export const localMoves = moveFinder(known, size, score)

const highest = (a, b) => b.total - a.total

// Count each new tile once and each reused letter in the main word half.
export const tileCost = (move) => (move.word.length + move.fresh.size) / 2
function preferShort(target) {
  // Trade up to four points of distance from the target for a tile saved.
  // This orders candidates without changing any play's actual score.
  const rank = (move) => Math.abs(move.total - target) + 4 * tileCost(move)
  return (a, b) => rank(a) - rank(b) || a.total - b.total
}

function after(board, move) {
  const next = new Map(board)
  for (const [p, ch] of move.fresh) next.set(p, ch)
  return next
}

// Check a previously discovered play again after the other player moves.
// Even when all its squares are free, the words it forms can change.
function replay(board, move) {
  const result = score(board, move.fresh)
  return result?.words.every(({ word }) => known.has(word)) ? result : null
}

function finishGame(board, options, gap) {
  if (gap < 0) return pass
  const finish = options
    .filter((m) => m.total < gap && matchesMarks(board, m.fresh))
    .sort(highest)[0]
  if (finish) return finish
  const wins = options.filter((m) => m.total > gap)
  return wins.sort(preferShort(gap + 1))[0] ?? options.sort(highest)[0]
}

// Jeff drew the last tile. Try compact replies first, but check every legal
// local finish on the resulting board, including newly opened premiums.
function defendLastTurn(game, options, threats, gap) {
  let best = pass
  let bestMargin = -Infinity
  for (const move of options) {
    const lead = move.total - gap
    if (lead <= bestMargin) continue
    const board = after(game.board, move)
    // If an existing threat still beats our best defense, prune this branch.
    const refuted = threats.some((threat) => {
      if (lead - threat.total > bestMargin) return false
      const reply = replay(board, threat)
      return (
        reply &&
        lead - reply.total <= bestMargin &&
        !matchesMarks(board, reply.fresh)
      )
    })
    if (refuted) continue
    let margin = lead // Jeff can always pass.
    for (const reply of localMoves(board, game.racks[0])) {
      if (lead - reply.total < margin && !matchesMarks(board, reply.fresh))
        margin = lead - reply.total
    }
    if (margin > 0) return move
    if (margin > bestMargin) {
      bestMargin = margin
      best = move
    }
  }
  return best
}

// If Sarah empties the bag, Jeff plays once and she gets the last reply.
// Check that she can cover every overtake, using only her actual refill.
function canClose(game, move, lead) {
  const board = after(game.board, move)
  const rack = leave(game.racks[1], move.fresh) + game.bag
  const threats = localMoves(board, game.racks[0]).sort(highest)
  let answer
  for (const threat of [...threats, pass]) {
    const gap = threat.total - lead
    if (gap < 0) break
    const next = after(board, threat)
    if (matchesMarks(next)) continue
    if (answer && replay(next, answer)?.total > gap) continue
    answer = localMoves(next, rack).sort(highest)[0]
    if (!answer || answer.total <= gap) return false
  }
  return true
}

export function opponent(game) {
  const { board, racks, log, scores, bag } = game
  const gap = scores[0] - scores[1]
  const lastTurn = log.length + 1 === game.endAt
  if (gap < 0 && (lastTurn || log.at(-1) === pass)) return pass
  const options = localMoves(board, racks[1])
  if (!options.length) return pass
  if (lastTurn) return finishGame(board, options, gap)

  // Keep Sarah's prepared openings whenever the same opportunity arises.
  const plan = moves[log.length]
  if (plan && gap > 0 && bag.length) {
    const prepared = options.find(
      (m) => m.word === plan.word && m.fresh.has(square(plan.start)),
    )
    if (
      prepared &&
      prepared.total > gap &&
      prepared.total - gap <= 60 &&
      (prepared.fresh.size < bag.length ||
        canClose(game, prepared, prepared.total - gap))
    )
      return prepared
  }

  const threats = localMoves(board, racks[0]).sort(highest)
  const danger = threats[0]?.total ?? 0
  if (!bag.length) {
    // Jeff plays last. Aim just above the best visible threat, then check
    // whether the reply would give him something even stronger.
    options.sort(preferShort(gap + danger + 8))
    const close = options.filter((m) => m.total - gap <= 60)
    const bigger = options.filter((m) => m.total - gap > 60)
    return defendLastTurn(game, [...close, pass, ...bigger], threats, gap)
  }

  // Try to stay within a sweep, even when Jeff has just played one.
  const buffer = 8
  const preferred = preferShort(gap + Math.max(50, danger + buffer))
  const close = options.filter((m) => m.total - gap <= 60).sort(preferred)
  if (!close.length) return gap < 0 ? pass : options.sort(preferred)[0]

  // Try to keep the last draw. Look ahead on a short list of candidates
  // while the bag is still in play to keep the board responsive.
  const endings = close
    .filter((m) => m.fresh.size >= bag.length)
    .sort(preferShort(gap + 24))
  for (const m of endings.slice(0, 10))
    if (canClose(game, m, m.total - gap)) return m

  const ongoing = close.filter((m) => m.fresh.size < bag.length)
  if (!ongoing.length) return close.sort(highest)[0]
  // Check blocks first when Jeff has a sweep-sized threat. A strong play
  // can open a new triple, so rescore his best counter on each new board.
  const blocks =
    danger >= 60
      ? ongoing.filter((m) => !replay(after(board, m), threats[0])).slice(0, 4)
      : []
  // Only widen the lead if none of the close replies covers his counter.
  // Allow a little more room without jumping to a double triple-word play.
  const fallback = options
    .filter(
      (m) =>
        m.total - gap > 60 && m.total - gap <= 75 && m.fresh.size < bag.length,
    )
    .sort(preferred)
    .slice(0, 3)
  const strongest = ongoing.reduce((a, b) => (a.total >= b.total ? a : b))
  const candidates = new Set([
    ...blocks,
    ...ongoing.slice(0, 6),
    strongest,
    ...fallback,
  ])
  let best
  let bestMargin = -Infinity
  for (const m of candidates) {
    const replies = localMoves(after(board, m), racks[0])
    const counter = replies.reduce(
      (max, reply) => Math.max(max, reply.total),
      0,
    )
    const margin = m.total - gap - counter
    if (margin > bestMargin) {
      best = m
      bestMargin = margin
    }
    if (margin >= buffer) break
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
