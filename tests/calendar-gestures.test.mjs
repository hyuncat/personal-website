import assert from 'node:assert/strict'
import test from 'node:test'
import { endingMoves } from '../dev/irina.mjs'
import { yardMoves } from '../dev/touch-grass.mjs'
import { traceWalk } from '../public/secret/s3/calendar/puzzles/happy-wanderers.js'
import {
  caught,
  initial,
  slide as apartmentSlide,
} from '../public/secret/s3/calendar/puzzles/irina-board.js'
import {
  followSlide,
  slidePaths,
} from '../public/secret/s3/calendar/puzzles/sliding-blocks.js'
import {
  outside,
  slide,
  start,
} from '../public/secret/s3/calendar/puzzles/touch-grass.js'

test('a near miss lets the sofa turn the corner only on release', () => {
  const sofa = { start: 25, pos: 25, move: slide(start, 1) }
  assert.deepEqual(followSlide(sofa, 8, 0, 2.75, false).path, [])
  assert.deepEqual(followSlide(sofa, 8, 0, 2.75, true).path, [17, 16])
  // A release in the starting square, or far outside, is still a no-op.
  assert.deepEqual(followSlide(sofa, 8, 0.6, 2.6, true).path, [])
  assert.deepEqual(followSlide(sofa, 8, -3, 3, true).path, [])
  // A legal drag ending by a wall keeps its current square on a tie.
  const moved = { ...sofa, pos: 17 }
  assert.deepEqual(followSlide(moved, 8, 0.5, 1.2, true).path, [])
})

test('apartment drops include all intermediate squares and stop on entering a tub', () => {
  const boxes = { start: 42, pos: 42, move: apartmentSlide(initial, 4) }
  assert.deepEqual(followSlide(boxes, 9, 5.75, 3, true).path, [41, 32])
  const cat = { start: 30, pos: 30, move: apartmentSlide(initial, 0) }
  const { path } = followSlide(cat, 9, 2.8, 2, true)
  assert.deepEqual(path, [29, 20])
  assert.ok(caught(cat.move.at(path[0])))
  const nearTub = { ...cat, move: apartmentSlide(endingMoves()[2], 0) }
  assert.deepEqual(followSlide(nearTub, 9, 0, 4, true).path, [29, 28, 27])
  assert.ok(nearTub.move.landing(27))
})

test('the Touch Grass preview follows a legal game to the first full exit', () => {
  let previous = start
  for (const positions of yardMoves()) {
    assert.equal(outside(previous), false)
    const i = previous.findIndex((p, j) => p !== positions[j])
    assert.deepEqual(positions, previous.with(i, positions[i]))
    assert.ok(slidePaths(previous[i], 8, slide(previous, i)).has(positions[i]))
    previous = positions
  }
  assert.equal(outside(previous), true)
})

test('Jeff needs both rows on the grass before he can fit in a single column', () => {
  const lawn = yardMoves().at(-1)
  const doorway = lawn.with(0, 42)
  assert.equal(outside(doorway), false)
  assert.ok(slide(doorway, 0).canStep(42, 50))
  assert.ok(!slide(doorway, 0).canStep(42, 43))
  assert.ok(slide(lawn, 0, true).canStep(50, 51))
  assert.ok(slide(doorway, 0, true).canStep(42, 43))

  // Back inside, another piece can occupy the column Jeff gave up.
  const inside = lawn.with(0, 34)
  assert.ok(!slide(inside, 5).canStep(27, 35))
  const boxes = slide(inside, 5, true)
  assert.ok(boxes.canStep(27, 35))
  assert.ok(!boxes.canStep(35, 34))
})

test('a butterfly swipe fills skipped squares and can retrace a turn', () => {
  const route = []
  for (const cell of [0, 14, 16, 23]) traceWalk(route, cell)
  assert.deepEqual(route, [0, 7, 14, 15, 16, 23])
  traceWalk(route, 16)
  traceWalk(route, 14)
  assert.deepEqual(route, [0, 7, 14])
})

test('the butterfly cannot jump diagonally, wrap a row or erase an earlier crossing', () => {
  const route = [0, 1, 8, 7]
  for (const cell of [7, 0, 6, 15, -1, 63]) traceWalk(route, cell)
  assert.deepEqual(route, [0, 1, 8, 7])
})
