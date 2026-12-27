import assert from 'node:assert/strict'
import test from 'node:test'
import acrossTheTable from '../public/secret/s3/calendar/puzzles/across-the-table.js'
import {
  commit,
  blanks,
  opening,
  finished,
  valueAt,
  hasWon,
  homeSlots,
  known,
  localMoves,
  marks,
  misplacedTiles,
  moves,
  opponent,
  pass,
  placement,
  premium,
  relocate,
  score,
  size,
  square,
  startGame,
  tileCost,
  tray,
} from '../public/secret/s3/calendar/puzzles/table-game.js'
import { words } from '../public/secret/s3/calendar/puzzles/table-words.js'
import {
  excluded,
  onRequestGet,
  verdict,
} from '../functions/secret/s3/calendar/word.ts'

function round(game, move = moves[game.log.length]) {
  const play = move === pass ? pass : placement(game.board, move)
  assert.ok(
    play?.words.every(({ word }) => known.has(word)),
    move.word,
  )
  commit(game, play)
  if (finished(game)) return
  const reply = opponent(game)
  assert.ok(reply.words.every(({ word }) => known.has(word)))
  for (const pos of reply.fresh.keys()) assert.ok(!game.board.has(pos))
  commit(game, reply)
}

const physicalTile = ([pos, ch]) => (blanks.has(pos) ? '?' : ch)

test('a legal deal reaches the puzzle from an empty board with all 100 tiles', () => {
  const game = startGame()
  const board = new Map()
  const scores = [0, 0]
  const played = []
  for (const [i, play] of opening.entries()) {
    const move = placement(board, play)
    assert.ok(move, play.word)
    if (!i) assert.ok(move.fresh.has(square('H8')))
    assert.ok(move.fresh.size <= 7)
    assert.equal(move.total, play.total)
    assert.ok(move.words.every((w) => known.has(w.word)))
    scores[i % 2] += move.total
    played.push([...move.fresh].map(physicalTile).join(''))
    for (const [pos, ch] of move.fresh) {
      assert.ok(!board.has(pos))
      board.set(pos, ch)
    }
  }
  assert.equal(board.size, 60)
  assert.deepEqual(game.board, board)
  assert.deepEqual(game.scores, scores)
  assert.equal(game.bag.length, 26)
  assert.equal(blanks.size, 3)
  for (const p of blanks) assert.equal(valueAt(p, board.get(p)), 0)
  // Construct a witness deal. Each seat draws its next letters in the
  // order it will spend them, followed by the rack visible in the puzzle.
  const queues = game.racks.map(
    (rack, player) => played.filter((_, i) => i % 2 === player).join('') + rack,
  )
  const racks = queues.map((q) => q.slice(0, 7))
  const tiles = queues.join('') + game.bag
  assert.equal(tiles.length, 100)
  const counts = [...'?ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(
    (ch) => tiles.split(ch).length - 1,
  )
  assert.deepEqual(
    counts,
    [
      3, 9, 2, 2, 4, 12, 2, 3, 3, 8, 1, 1, 4, 2, 5, 8, 2, 1, 6, 5, 6, 3, 2, 2,
      1, 2, 1,
    ],
  )
  for (const [i, spent] of played.entries()) {
    const seat = i % 2
    assert.ok(racks[seat].startsWith(spent))
    queues[seat] = queues[seat].slice(spent.length)
    racks[seat] = queues[seat].slice(0, 7)
  }
  assert.deepEqual(racks, game.racks)
})

test('taking the unique highest-scoring play each turn spells DISTANCE and wins', () => {
  const game = startGame()
  assert.equal(premium.size, 56)
  assert.ok(marks.every((p) => !game.board.has(p)))
  let read = ''
  for (const expected of ['DI', 'DIS', 'DISTAN', 'DISTANCE']) {
    assert.equal(hasWon(game), false)
    const [best, runnerUp] = localMoves(game.board, game.racks[0]).sort(
      (a, b) => b.total - a.total,
    )
    assert.ok(best.total > runnerUp.total, `${best.word} ties ${runnerUp.word}`)
    assert.deepEqual(best, placement(game.board, moves[game.log.length]))
    commit(game, best)
    commit(game, opponent(game))
    for (const play of game.log.slice(-2)) {
      for (const p of [...play.fresh.keys()].sort((a, b) => a - b))
        if (marks.includes(p)) read += game.board.get(p)
      assert.ok(play.words.every(({ word }) => known.has(word)))
    }
    assert.equal(read, expected)
    assert.equal(game.bag.length, [17, 9, 0, 0][game.log.length / 2 - 1])
  }
  assert.deepEqual(game.scores, [378, 376])
  assert.equal(hasWon(game), true)
  assert.equal(game.board.size, 96)
  assert.deepEqual(game.racks, ['', 'LSMY'])
  assert.throws(() => commit(game, pass), /Game over/)
  assert.deepEqual(
    game.log.map((p) => p.word),
    moves.map((m) => m.word),
  )
  assert.deepEqual(
    game.log.map((p) => p.total),
    [67, 64, 74, 65, 60, 15, 76, 72],
  )
  assert.deepEqual(
    game.log[1].words.map((w) => w.value),
    [31, 2, 31],
  )
  assert.deepEqual(
    game.log.map((p) => p.fresh.size),
    [7, 2, 7, 1, 7, 2, 7, 3],
  )
})

test('a win needs the final lead and all eight marked letters in any order', () => {
  const game = startGame()
  game.scores = [400, 398]
  game.endAt = 1
  marks.forEach((p, i) => game.board.set(p, 'ACDEINST'[i]))
  assert.equal(hasWon(game), false)
  game.log.push(pass)
  assert.equal(hasWon(game), true)
  game.scores[0] = 398
  assert.equal(hasWon(game), false)
  game.scores[0] = 397
  assert.equal(hasWon(game), false)
  game.scores[0] = 400
  game.board.delete(marks[0])
  assert.equal(hasWon(game), false)
  game.board.set(marks[0], 'C')
  assert.equal(hasWon(game), false)
})

test('Sarah takes the closest winning reply if KEEF would leave a wrong letter', () => {
  const game = startGame()
  for (const move of moves.slice(0, -1))
    commit(game, placement(game.board, move))
  game.board.set(square('D7'), 'A')
  const reply = opponent(game)
  assert.equal(reply.word, 'KEEFS')
  assert.equal(reply.total, 75)
  commit(game, reply)
  assert.deepEqual(game.scores, [378, 379])
  assert.equal(hasWon(game), false)
})

test('replaying the saved moves in a different drag order preserves the result', () => {
  const game = startGame()
  for (let i = 0; i < 4; i++) round(game)
  const plays = game.log
    .filter((_, i) => i % 2 === 0)
    .map((m) => [...m.fresh].reverse())
  assert.equal(acrossTheTable({ progress: { plays } }).verify(), true)
  assert.equal(
    acrossTheTable({ progress: { plays: plays.slice(0, 3) } }).verify(),
    false,
  )
})

test('ERUDITE scores both crosses and leaves the R and E for later sweeps', () => {
  const game = startGame()
  round(game)
  assert.deepEqual(game.log[0].words, [
    { word: 'FADE', value: 8 },
    { word: 'DRAG', value: 8 },
    { word: 'ERUDITE', value: 11 },
  ])
  assert.equal(game.board.get(square('B7')), 'R')
  assert.equal(game.board.get(square('G7')), 'E')
  assert.equal(game.log[1].word, 'QI')
})

test('an alternate opening sweep gets a close game even with a 180-point reply available', () => {
  const game = startGame()
  // Recreate the former opening rack using the same 100 physical tiles.
  let pool = game.bag + game.racks[0]
  game.racks[0] = 'READING'
  for (const letter of game.racks[0]) pool = pool.replace(letter, '')
  assert.equal(pool.length, game.bag.length)
  game.bag = pool
  const sweep = placement(game.board, {
    word: 'READING',
    start: 'E11',
    step: 1,
  })
  assert.equal(sweep.fresh.size, 7)
  assert.equal(sweep.total, 62)
  commit(game, sweep)
  assert.ok(localMoves(game.board, game.racks[1]).some((m) => m.total === 180))
  while (!finished(game)) {
    commit(game, opponent(game))
    const lead = game.scores[1] - game.scores[0]
    assert.ok(lead > 0 && lead <= 60, `Sarah leads by ${lead}`)
    if (finished(game)) break
    const plays = localMoves(game.board, game.racks[0])
    commit(game, plays.sort((a, b) => b.total - a.total)[0] ?? pass)
  }
  assert.ok(game.scores[1] > game.scores[0])
  assert.ok(game.scores[1] - game.scores[0] <= 10)
  assert.equal(hasWon(game), false)
})

test('after ERUDITE and GIP, taking the best remaining scores still loses', () => {
  const game = startGame()
  round(game)
  round(game, { word: 'GIP', start: 'F11', step: 1 })
  while (!finished(game)) {
    const plays = localMoves(game.board, game.racks[0])
    commit(game, plays.sort((a, b) => b.total - a.total)[0] ?? pass)
    if (!finished(game)) commit(game, opponent(game))
  }
  assert.ok(game.scores[1] > game.scores[0])
  assert.equal(hasWon(game), false)
})

test('short plays use the same bag and four passes end play early', () => {
  const game = startGame()
  round(game, { word: 'FADE', start: 'A4', step: size })
  assert.equal(game.racks[0], 'IRDUETO')
  assert.equal(game.bag.length, 25 - game.log[1].fresh.size)
  assert.equal(score(game.board, new Map([[square('C7'), 'A']])), null)
  assert.equal(score(game.board, new Map([[square('A15'), 'A']])), null)
  assert.equal(
    score(
      game.board,
      new Map([
        [square('B7'), 'E'],
        [square('F7'), 'N'],
      ]),
    ),
    null,
  )
  round(game, pass)
  assert.equal(finished(game), false)
  const remaining = game.bag.length
  assert.ok(remaining > 0)
  round(game, pass)
  assert.equal(finished(game), true)
  assert.equal(game.bag.length, remaining)
  assert.equal(game.board.size + game.racks.join('').length + remaining, 100)
})

test('the old shortcut on O12 no longer forms a playable cross', () => {
  const game = startGame()
  round(game)
  const old = placement(game.board, { word: 'GIPONS', start: 'J12', step: 1 })
  assert.equal(old.words[0].word, 'AXIALLYS')
  assert.ok(!known.has(old.words[0].word))
  round(game, { word: 'GIPONS', start: 'F11', step: 1 })
  assert.equal(game.log[2].total, 37)
  assert.ok(game.scores[1] > game.scores[0])
})

test('Sarah keeps a one-point lead after a high-scoring detour', () => {
  const game = startGame()
  for (const [word, start, step = 1] of [
    ['ERUDITE', 'A7'],
    ['AZURITES', 'E1'],
    ['OPTING', 'E11'],
    ['BAM', 'E2'],
  ]) {
    round(game, { word, start, step })
    assert.ok(game.scores[1] - game.scores[0] <= 60)
  }
  // Sarah took the last draw. Test every locally known play that can
  // overtake her, including plays that could block her planned reply.
  assert.equal(game.endAt, game.log.length + 2)
  const threats = localMoves(game.board, game.racks[0]).filter(
    (move) => game.scores[0] + move.total >= game.scores[1],
  )
  assert.ok(threats.length > 1)
  for (const threat of threats) {
    const branch = structuredClone(game)
    commit(branch, threat)
    commit(branch, opponent(branch))
    assert.ok(branch.scores[1] > branch.scores[0], threat.word)
  }
  round(game, { word: 'THEIN', start: 'A12', step: 1 })
  assert.ok(finished(game))
  assert.deepEqual(game.scores, [322, 323])
  assert.equal(game.log.at(-1).word, 'LO')
  assert.equal(hasWon(game), false)
  assert.equal(game.board.size + game.racks.join('').length, 100)
})

test('new tiles count once and reused letters half when comparing replies', () => {
  const game = startGame()
  for (const m of moves.slice(0, -1)) commit(game, placement(game.board, m))
  const keef = placement(game.board, moves.at(-1))
  const extension = placement(game.board, {
    word: 'AZURITES',
    start: 'E1',
    step: 1,
  })
  assert.equal(tileCost(keef), 3.5)
  assert.equal(tileCost(extension), 4.5)
  assert.equal(keef.total, 72)
  assert.equal(extension.total, 54)
})

test('Sarah prefers a compact win even when the winning scores differ', () => {
  const game = startGame()
  commit(game, pass)
  game.endAt = 2
  game.scores[0] = game.scores[1] + 24
  const longer = placement(game.board, {
    word: 'SLIMY',
    start: 'G7',
    step: size,
  })
  assert.equal(longer.total, 25)
  const reply = opponent(game)
  assert.equal(reply.word, 'MY')
  assert.equal(reply.total, 26)
  game.scores[0] = game.scores[1] + reply.total
  assert.ok(opponent(game).total > reply.total)
})

test('every cached reply in the search fits the rack, scores normally and makes valid crosses', () => {
  const game = startGame()
  round(game)
  const options = localMoves(game.board, game.racks[0])
  const seen = new Set()
  for (const move of options) {
    const key = JSON.stringify([...move.fresh])
    assert.ok(!seen.has(key))
    seen.add(key)
    assert.ok(move.words.every(({ word }) => known.has(word)))
    assert.deepEqual(score(game.board, move.fresh), move)
    let rack = game.racks[0]
    for (const letter of move.fresh.values()) {
      assert.ok(rack.includes(letter))
      rack = rack.replace(letter, '')
    }
  }
  assert.ok(options.some((m) => m.word === 'PIT' && m.fresh.has(square('F5'))))
  assert.ok(options.some((m) => m.word === 'GIPONS' && m.total === 37))
})

test('when Jeff draws the last tile he also takes the last turn', () => {
  const game = startGame()
  for (let i = 0; i < 2; i++) round(game)
  // Exercise the shared bag rule with just one tile available for a refill.
  game.bag = game.bag.slice(0, 1)
  commit(game, placement(game.board, moves[4]))
  assert.equal(game.racks[0].length, 1)
  assert.equal(game.endAt, 7)
  commit(game, opponent(game))
  assert.equal(finished(game), false)
  const finishes = localMoves(game.board, game.racks[0])
  assert.ok(finishes.length)
  for (const move of finishes)
    assert.ok(game.scores[1] > game.scores[0] + move.total)
  commit(game, pass)
  assert.equal(finished(game), true)
})

test('dragging slides rack tiles, swaps loose tiles and keeps unique slots', () => {
  const start = homeSlots()
  const slide = relocate(start, tray, tray + 2)
  assert.deepEqual(slide.slice(0, 3), [tray + 2, tray, tray + 1])
  const placed = relocate(relocate(slide, tray, 90), tray + 1, 91)
  const swap = relocate(placed, 90, 91)
  assert.deepEqual(swap.slice(1, 3), [91, 90])
  const back = relocate(relocate(swap, 91, tray + 3), 90, tray + 5)
  assert.deepEqual(
    back.sort((a, b) => a - b),
    start,
  )
})

test('misplaced letters clear as the draft connects and gaps close', () => {
  const { board } = startGame()
  const draft = new Map([[square('B7'), 'R']])
  assert.deepEqual(misplacedTiles(board, draft), new Set(draft.keys()))
  draft.set(square('A7'), 'E') // joins FAD at A6
  assert.equal(misplacedTiles(board, draft).size, 0)
  draft.set(square('D7'), 'D')
  assert.deepEqual(misplacedTiles(board, draft), new Set([square('D7')]))
  draft.set(square('C7'), 'U')
  assert.equal(misplacedTiles(board, draft).size, 0)
  draft.set(square('B8'), 'N')
  assert.deepEqual(misplacedTiles(board, draft), new Set([square('B8')]))
})

test('a fixed letter can bridge loose tiles, but the board edge cannot', () => {
  const board = new Map([[square('N1'), 'A']])
  const draft = new Map([
    [square('M1'), 'R'],
    [square('O1'), 'N'],
    [square('A2'), 'G'],
  ])
  assert.deepEqual(misplacedTiles(board, draft), new Set([square('A2')]))
})

function setupTable(t, progress = {}) {
  const element = () => ({
    classList: { toggle() {} },
    addEventListener() {},
    focus() {},
    setAttribute(key, value) {
      this[key] = value
    },
  })
  const elements = new Map()
  const get = (id) => {
    if (!elements.has(id)) elements.set(id, element())
    return elements.get(id)
  }
  globalThis.document = { getElementById: get }
  globalThis.matchMedia = () => ({ matches: true })
  t.after(() => {
    delete globalThis.document
    delete globalThis.matchMedia
  })
  const lookup = t.mock.method(globalThis, 'fetch', async (url) =>
    Response.json({
      word: new URL(url, 'https://example.org').searchParams.get('word'),
      valid: false,
    }),
  )
  const cells = Array.from({ length: tray + 7 }, (_, pos) => ({
    ...element(),
    dataset: { pos },
  }))
  const table = get('word-table')
  table.querySelectorAll = () => cells
  table.querySelector = () => ({ children: [] })
  table.isConnected = true
  const type = (pos, key) =>
    table.onkeydown({ target: cells[pos], key, preventDefault() {} })
  const finishPuzzle = t.mock.fn(() => {
    progress.done = true
  })
  const setup = () =>
    acrossTheTable({ progress, changed() {}, finishPuzzle }).setup()
  setup()
  const play = get('play-word')
  const status = get('table-msg')
  return { get, type, cells, play, status, lookup, finishPuzzle, setup }
}

test('an incompatible first move from the previous deal starts a fresh game', (t) => {
  const old = [...'GRADINE'].map((ch, i) => [square('A7') + i, ch])
  const { get, cells, lookup } = setupTable(t, { plays: [old] })
  assert.equal(get('lower-score').textContent, startGame().scores[0])
  assert.match(cells[square('C7')]['aria-label'], /empty/)
  assert.equal(lookup.mock.callCount(), 0)
})

test('a saved NASPA-approved play resumes without another lookup', async (t) => {
  const { get, type, play, lookup, setup } = setupTable(t)
  lookup.mock.mockImplementation(async () =>
    Response.json({ word: 'REDUB', valid: true }),
  )
  const game = startGame()
  const redub = placement(game.board, {
    word: 'REDUB',
    start: 'A2',
    step: 1,
  })
  for (const [pos, ch] of redub.fresh) type(pos, ch)
  await play.onclick()
  setup()
  assert.equal(get('lower-score').textContent, game.scores[0] + redub.total)
  assert.equal(lookup.mock.callCount(), 1)
})

test('PIT at F5 after ERUDITE and QI plays for 11 without a network lookup', async (t) => {
  const { get, type, play, lookup } = setupTable(t)
  for (const [i, ch] of [...'ERUDITE'].entries()) type(square('A7') + i, ch)
  await play.onclick()
  assert.equal(get('upper-score').textContent, 224)
  assert.equal(get('lower-score').textContent, 168)
  type(square('F5'), 'P')
  assert.equal(play.textContent, 'Play · 11')
  await play.onclick()
  assert.equal(get('lower-score').textContent, 179)
  assert.equal(lookup.mock.callCount(), 0)
})

test('both players use the same local word cache and Crossplay exclusions', () => {
  assert.equal([...known].filter((word) => word.length === 2).length, 107)
  assert.ok(words.size > 20_000)
  assert.ok([...words].every((word) => /^[A-Z]{3,7}$/.test(word)))
  for (const word of excluded) {
    assert.ok(!known.has(word))
    assert.ok(!words.has(word))
  }
  assert.ok(words.has('PIN'))
  assert.ok(known.has('PIN'))
})

test('Dictionary checks common words and two-letter misses locally and remembers NASPA results', async (t) => {
  const { get, lookup } = setupTable(t)
  async function check(word) {
    await get('table-check').onsubmit({
      preventDefault() {},
      currentTarget: { querySelector: () => ({ value: word }) },
    })
    return get('lookup-result').textContent
  }
  for (const word of ['QI', 'PIN', 'SPIN', 'TABLE', 'FRIEND', 'PLAYING'])
    assert.equal(await check(word.toLowerCase()), word + ' is playable.')
  assert.equal(await check('ZZ'), 'ZZ isn’t playable.')
  assert.equal(lookup.mock.callCount(), 0)
  lookup.mock.mockImplementation(async () =>
    Response.json({ word: 'PINEAPPLE', valid: true }),
  )
  assert.equal(await check('PINEAPPLE'), 'PINEAPPLE is playable.')
  assert.equal(await check('pineapple'), 'PINEAPPLE is playable.')
  assert.equal(lookup.mock.callCount(), 1)
})

test('Play explains invalid drafts and finishes a win without another submission', async (t) => {
  const { get, type, cells, play, status, lookup, finishPuzzle, setup } =
    setupTable(t)
  type(square('B7'), 'i')
  assert.equal(play.disabled, false)
  assert.match(cells[square('B7')].className, /misplaced/)
  await play.onclick()
  assert.equal(
    status.textContent,
    'Placed tiles should be connected to an existing tile on the board.',
  )
  assert.equal(lookup.mock.callCount(), 0)
  type(square('A7'), 'e')
  type(square('C7'), 'r')
  assert.doesNotMatch(cells[square('A7')].className, /misplaced/)
  await play.onclick()
  assert.equal(status.textContent, 'Word invalid.')
  assert.match(cells[square('C7')].className, /loose/)
  get('recall').onclick()

  const game = startGame()
  while (!finished(game)) {
    assert.equal(finishPuzzle.mock.callCount(), 0)
    round(game)
    for (const [pos, ch] of game.log.at(-2).fresh) type(pos, ch)
    await play.onclick()
  }
  assert.equal(status.textContent, 'You won by 2.')
  assert.equal(finishPuzzle.mock.callCount(), 1)
  setup()
  assert.equal(finishPuzzle.mock.callCount(), 1)
})

test('a dropped dictionary connection gets one retry within the same deadline', async (t) => {
  const request = new Request('https://example.org/?word=PIN')
  const lookup = t.mock.method(globalThis, 'fetch', async () => {
    throw new TypeError('Connection reset')
  })
  lookup.mock.mockImplementationOnce(
    async () =>
      new Response(
        '<div content=result><span>Word:</span> <span class=content>PIN</span>' +
          '<li><a>PIN</a><div class=lexicons><span>NWL2023</span></div></li>',
      ),
    1,
  )
  const response = await onRequestGet({ request })
  assert.deepEqual(await response.json(), { word: 'PIN', valid: true })
  const calls = lookup.mock.calls
  assert.equal(calls.length, 2)
  assert.equal(calls[0].arguments[1].signal, calls[1].arguments[1].signal)
  const unavailable = await onRequestGet({ request })
  assert.equal(unavailable.status, 503)
  assert.equal(lookup.mock.callCount(), 4)
})

test('the dictionary rejects Crossplay exclusions before contacting NASPA', async () => {
  for (const word of [
    'Biro',
    'ASBESTINE',
    'TASERED',
    'ADRENALINS',
    'ROLLERBLADING',
  ]) {
    assert.equal(known.has(word.toUpperCase()), false)
    const response = await onRequestGet({
      request: new Request('https://example.org/?word=' + word),
    })
    assert.deepEqual(await response.json(), {
      word: word.toUpperCase(),
      valid: false,
    })
  }
})

test('NASPA labels must include the current spelling and the exact edition', () => {
  const word =
    '<div content=result><span>Word:</span> <span class=content>QI</span>'
  const item = (w, label) =>
    `<li><a>${w}</a><div class=lexicons><span>${label}</span></div></li>`
  assert.equal(verdict(word + item('QI', 'NWL2023'), 'QI'), true)
  assert.equal(
    verdict(word + item('QI', 'NWL2020') + item('QIS', 'NWL2023'), 'QI'),
    false,
  )
  assert.equal(verdict('<div content=result>\nQQQQQ undef', 'QQQQQ'), false)
  assert.equal(verdict('temporarily unavailable', 'QI'), null)
})
