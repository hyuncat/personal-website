import assert from 'node:assert/strict'
import test from 'node:test'
import { exampleJumps } from '../dev/solitaire.mjs'
import {
  destinations,
  historyOf,
  holes,
  jump,
  replayLetters,
  start,
} from '../public/secret/s3/calendar/puzzles/solitaire.js'
import { memories } from '../public/secret/s3/calendar/memories.js'
import { picture, stars } from '../public/secret/s3/calendar/tiles.js'

const interleaved = `
  10-24 15-17 2-16 4-2 17-15 14-16 19-17 16-18 28-14 29-15
  14-16 23-9 2-16 25-23 11-25 31-29 16-30 33-31 46-32 25-39
  30-32 44-30 29-31 31-33 34-32 20-34 45-31 31-33 34-32 39-25 25-27`
  .trim()
  .split(/\s+/)
  .map((pair) => pair.split('-').map(Number))

test('the only opening jumps are into the center, over one neighbor', () => {
  assert.equal(holes.length, 33)
  assert.equal(start.size, 32)
  assert.deepEqual(
    [...start].flatMap((p) => destinations(start, p).map((to) => [p, to])),
    [
      [10, 24],
      [22, 24],
      [26, 24],
      [38, 24],
    ],
  )
  const board = jump(start, 10, 24)
  assert.equal(board.size, 31)
  assert.ok(board.has(24) && !board.has(10) && !board.has(17))
  assert.equal(start.size, 32)
  assert.equal(jump(start, 8, 24), null)
  assert.equal(jump(start, 16, 24), null)
  assert.equal(jump(board, 3, 17), null) // missing neighbor
  assert.equal(jump(new Set([20, 21]), 20, 22), null) // wraps rows
  assert.equal(jump(new Set([2, 3]), 2, 0), null) // off the cross
})

test('unfinished games have no replay, and a bad saved move cannot skip ahead', () => {
  assert.deepEqual(replayLetters(exampleJumps.slice(0, 30), 'PLAY'), [])
  assert.deepEqual(
    historyOf([
      [10, 24],
      [10, 24],
      [15, 17],
    ]),
    historyOf([[10, 24]]),
  )
  assert.deepEqual(historyOf(undefined), [start])
})

test('the preview spells PLAY on two consecutive left, down, right, up runs', () => {
  const marks = replayLetters(exampleJumps, memories[3].rebus)
  assert.deepEqual(
    marks.map((m) => m.index + 1),
    [18, 19, 20, 21, 28, 29, 30, 31],
  )
  assert.deepEqual(
    marks.map((m) => m.direction),
    [-2, 14, 2, -14, -2, 14, 2, -14],
  )
})

test('the letters follow jump order even when other moves separate the captures', () => {
  const { rebus } = memories[3]
  for (const game of [exampleJumps, interleaved]) {
    const original = replayLetters(game, rebus)
    for (const rotate of [
      (p) => p,
      (p) => 7 * (p % 7) + 6 - Math.floor(p / 7),
      (p) => 48 - p,
      (p) => 7 * (6 - (p % 7)) + Math.floor(p / 7),
    ]) {
      const moves = game.map((pair) => pair.map(rotate))
      const history = historyOf(moves)
      assert.equal(history.length, 32)
      const marks = replayLetters(moves, rebus)
      assert.equal(marks.map((m) => m.letter).join(''), 'PLAYPLAY')
      assert.equal(new Set(marks.map((m) => m.hole)).size, 8)
      for (const [i, { index, hole, direction }] of marks.entries()) {
        if (i) assert.ok(index > marks[i - 1].index)
        const [from, to] = moves[index]
        assert.equal(hole, (from + to) / 2)
        assert.equal(direction, to - from)
        assert.equal(direction, marks[i % 4].direction)
        assert.equal(index, original[i].index)
        assert.equal(hole, rotate(original[i].hole))
        assert.ok(history[index].has(hole))
        assert.ok(history.slice(index + 1).every((board) => !board.has(hole)))
      }
    }
  }
})

test('swapping independent jumps changes the clue even with the same final board', () => {
  const moves = [...exampleJumps]
  moves.splice(17, 2, moves[18], moves[17])
  const history = historyOf(moves)
  assert.deepEqual(history.at(-1), historyOf(exampleJumps).at(-1))
  const marks = replayLetters(moves, 'PLAY')
  const holes = marks.map((m) => m.hole)
  assert.notDeepEqual(
    holes,
    replayLetters(exampleJumps, 'PLAY').map((m) => m.hole),
  )
  assert.equal(new Set(holes).size, 8)
  assert.equal(marks.map((m) => m.letter).join(''), 'PLAYPLAY')
  for (const [i, { index, hole, direction }] of marks.entries()) {
    if (i) assert.ok(index > marks[i - 1].index)
    assert.equal(direction, marks[i % 4].direction)
    assert.ok(history[index].has(hole))
    assert.ok(!history[index + 1].has(hole))
    assert.ok(!history.at(-1).has(hole))
  }
})

test('the Solitaire rebus still contributes R in the sixth position', () => {
  assert.equal(memories[3].rebus, 'PLAY')
  assert.equal(picture[5], 3)
  assert.equal(memories[3].answer.replaceAll(' ', '')[stars[5] - 1], 'R')
})
