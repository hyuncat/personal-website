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
  marks,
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
  tray,
} from '../public/secret/s3/calendar/puzzles/table-game.js'
import { onRequestGet, verdict } from '../functions/secret/s3/calendar/word.ts'

function round(game, move = moves[game.log.length]) {
  commit(game, move === pass ? pass : placement(game.board, move))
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

test('four sweeps win by one and the dots read in placement order', () => {
  const game = startGame()
  assert.equal(premium.size, 56)
  assert.ok(marks.every((p) => !game.board.has(p)))
  let read = ''
  for (const expected of ['DI', 'DIS', 'DISTAN', 'DISTANCE']) {
    assert.equal(hasWon(game), false)
    round(game)
    for (const play of game.log.slice(-2)) {
      for (const p of [...play.fresh.keys()].sort((a, b) => a - b))
        if (marks.includes(p)) read += game.board.get(p)
      assert.ok(play.words.every(({ word }) => known.has(word)))
    }
    assert.equal(read, expected)
    assert.equal(game.bag.length, [17, 9, 0, 0][game.log.length / 2 - 1])
  }
  assert.deepEqual(game.scores, [371, 370])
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
    [60, 64, 74, 65, 60, 15, 76, 72],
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

test('the result depends only on reaching the end and the two scores', () => {
  const game = { log: [pass, pass], scores: [400, 398], endAt: 3 }
  assert.equal(hasWon(game), false)
  game.log.push(pass)
  assert.equal(hasWon(game), true)
  game.scores[0] = 398
  assert.equal(hasWon(game), false)
  game.scores[0] = 397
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

test('the 60-point decoy and a higher-scoring sweep both lose on points', () => {
  for (const [step, total] of [
    [1, 60],
    [size, 81],
  ]) {
    const game = startGame()
    round(game, { word: 'READING', start: 'A7', step })
    assert.equal(game.log[0].total, total)
    assert.equal(game.log[1].word, 'MAXILLARY')
    assert.equal(game.log[1].fresh.size, 2)
    assert.equal(game.log[1].total, 23 * 3 * 3 + 12)
    assert.deepEqual(game.racks, ['OINPMGS', 'LSIQJHK'])
    while (!finished(game)) round(game, pass)
    assert.ok(game.scores[1] > game.scores[0])
  }
})

test('short plays use the same bag and can extend the game', () => {
  const game = startGame()
  round(game, { word: 'PASTA', start: 'C3', step: size })
  assert.deepEqual(game.racks, ['IRDGENO', 'LSIQJIN'])
  assert.equal(game.bag.length, 23)
  assert.equal(score(game.board, new Map([[square('C7'), 'A']])), null)
  assert.equal(score(game.board, new Map([[square('A15'), 'A']])), null)
  assert.equal(
    score(
      game.board,
      new Map([
        [square('B7'), 'E'],
        [square('E7'), 'N'],
      ]),
    ),
    null,
  )
  for (let i = 0; i < 3; i++) round(game, pass)
  assert.equal(finished(game), false)
  const remaining = game.bag.length
  assert.ok(remaining > 0)
  while (!finished(game)) round(game, pass)
  assert.equal(game.bag.length, 0)
  assert.equal(game.board.size + game.racks.join('').length, 100)
})

test('blocking MAXILLARY for 93 still leaves a scoring reply on the other edge', () => {
  const game = startGame()
  round(game)
  round(game, { word: 'GIPONS', start: 'J12', step: 1 })
  assert.equal(game.log[2].total, 93)
  assert.equal(game.log[3].word, 'LAZURITES')
  assert.equal(game.log[3].total, 180)
  for (const [word, start, step] of [
    ['ME', 'G2', 1],
    ['EAT', 'I11', 1],
    ['IN', 'O1', size],
  ])
    round(game, { word, start, step })
  assert.equal(game.bag.length, 0)
  assert.equal(finished(game), true)
  assert.ok(game.log.every((m) => m.words.every((w) => known.has(w.word))))
  assert.ok(game.scores[1] > game.scores[0])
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
