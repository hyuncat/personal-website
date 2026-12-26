import assert from 'node:assert/strict'
import test from 'node:test'
import { endingMoves, route, toSonic } from '../dev/irina.mjs'
import { memories } from '../public/secret/s3/calendar/memories.js'
import {
  cameraThought,
  fieldPath,
} from '../public/secret/s3/calendar/puzzles/irina-art.js'
import { signOff } from '../public/secret/s3/calendar/puzzles/irina-lettering.js'
import {
  adjacent,
  cameras,
  caught,
  destinations,
  directions,
  discoveries,
  drop,
  goal,
  initial,
  locked,
  pieces,
  returnHome,
  slide,
  toyAtReach,
  tubAt,
  unfinished,
  views,
  won,
  x,
  y,
} from '../public/secret/s3/calendar/puzzles/irina-board.js'

test('the camera thoughts read in apartment order and spell the hidden answer', () => {
  const positions = cameras.map(([p]) => p)
  assert.deepEqual(
    positions,
    [...positions].sort((a, b) => a - b),
  )
  assert.equal(signOff.length, cameras.length)
  assert.equal(
    signOff.join(' '),
    'Been up running nonstop. Off until tomorrow.',
  )
  assert.equal(
    signOff
      .map((word) => word[0])
      .join('')
      .toUpperCase(),
    memories[7].answer,
  )
  for (const i of cameras.keys()) {
    assert.match(cameraThought(i), /class="camera-thought"/)
    assert.doesNotMatch(cameraThought(i), /undefined|NaN/)
  }
})

test('clocking out removes only that camera’s coverage, including at overlaps', () => {
  const original = views(initial.positions)
  const off = []
  for (const i of [0, 4, 2, 6, 1, 3, 5]) {
    off.push(i)
    assert.deepEqual(
      views(initial.positions, off),
      original.map((field, j) => (off.includes(j) ? [] : field)),
    )
  }
  const crossing = initial.positions.slice()
  crossing[0] = 78
  assert.ok(caught(crossing, [4]))
  assert.ok(caught(crossing, [5]))
  assert.ok(!caught(crossing, [4, 5]))
  assert.ok(!caught(crossing, off))
})

test('camera shading rounds the shared perimeter and keeps separate areas distinct', () => {
  const contours = (cells) =>
    fieldPath(cells)
      .split('Z')
      .filter(Boolean)
      .map((loop) => loop.split('Q').length - 1)

  assert.deepEqual(contours([]), [])
  assert.deepEqual(contours([0, 1, 9, 10, 10]), [4]) // overlapping views
  assert.deepEqual(contours([0, 1, 9]), [6]) // L-shaped area
  assert.deepEqual(contours([0, 10]), [4, 4]) // diagonal contact
  assert.deepEqual(contours([18, 27]), [4, 4]) // opposite sides of a wall
  assert.deepEqual(contours([0, 1, 2, 9, 11, 18, 19, 20]), [4, 4]) // safe center
})

function play(sequence) {
  const states = [initial]
  for (const token of sequence.trim().split(/\s+/)) {
    const [, index, path] = token.match(/^(\d+)([URDL]+)$/)
    const i = Number(index)
    const state = states.at(-1)
    const move = slide(state, i)
    let p = state.positions[i]
    for (const direction of path) {
      assert.ok(!move.landing(p), 'Jumping into a tub ends the move')
      const q = p + directions['URDL'.indexOf(direction)]
      assert.ok(move.canStep(p, q), `${token} blocked at ${p} → ${q}`)
      assert.ok(!caught(move.at(q)), `${token} caught at ${q}`)
      p = q
    }
    states.push(drop(state, move.at(p)))
  }
  return states
}

test('a safe route carries Irina in both tubs and touches both toys before the flag', () => {
  const states = play(route)
  assert.deepEqual(endingMoves(), states.slice(1))
  assert.deepEqual([x(initial.positions[0]), y(initial.positions[0])], [3, 3])
  for (const [entry, ride, tub] of [
    [4, 6, 15],
    [34, 35, 20],
  ]) {
    const before = states[ride - 1].positions
    const after = states[ride].positions
    assert.equal(tubAt(states[entry].positions), tub)
    assert.equal(tubAt(after), tub)
    assert.notEqual(before[tub], after[tub])
    assert.equal(after[0] - before[0], after[tub] - before[tub])
  }
  assert.ok(states.slice(0, -1).every((state) => !won(state)))
  const final = states.at(-1)
  assert.equal(final.positions[0], goal)
  assert.ok(won(final))
  for (const missing of [1, 2, 4, 8])
    assert.ok(!won({ ...final, collected: final.collected ^ missing }))
})

test('an early arrival triggers the thought only at the flag, even with a moved bed', () => {
  const early = play(
    route.replace('0UU 20D 0D', '').replace('0DLLLDDD', '0DLLLDD 0D'),
  )
  assert.equal(early.at(-2).positions[0], 99)
  assert.equal(early.at(-2).positions[10], 91)
  assert.ok(early.slice(0, -1).every((state) => !unfinished(state)))
  assert.equal(early.at(-1).positions[0], goal)
  assert.ok(unfinished(early.at(-1)))
  assert.ok(!won(early.at(-1)))
  assert.ok(!unfinished(play(route).at(-1)))
})

test('discoveries appear once in encounter order, including after undo or a catch', () => {
  const states = play(route)
  assert.deepEqual(discoveries(states.slice(0, 4)), [])
  assert.deepEqual(discoveries(states.slice(0, 10)), [15, 37])
  assert.deepEqual(discoveries(states.slice(0, 34)), [15, 37, 38])
  assert.deepEqual(discoveries(states), [15, 37, 38, 20])
  const home = returnHome(states.at(-1))
  assert.deepEqual(discoveries([...states, home]), [15, 37, 38, 20])
})

test('a repeat encounter tips each toy again without moving or duplicating it', () => {
  const states = play(route)
  for (const [step, toy] of [
    [9, 37],
    [24, 38],
  ]) {
    const first = states[step]
    const { positions } = first
    const nudge = toyAtReach(positions, positions[toy])
    assert.equal(nudge, toy)
    assert.ok(first.tilts[toy])
    const again = drop(first, positions, nudge)
    assert.equal(again.tilts[toy], -first.tilts[toy])
    assert.equal(again.collected, first.collected)
    assert.deepEqual(again.positions, positions)
    assert.deepEqual(returnHome(again).tilts, again.tilts)
    assert.deepEqual(states[step + 1].tilts, first.tilts)
  }
  const repeat = play(toSonic + ' 0L 0R')
  assert.equal(repeat.at(-1).tilts[37], -repeat.at(-3).tilts[37])
})

test('only Irina unlocks toys and tubs, and toys remain solid after unlocking', () => {
  const states = play(route)
  for (const [piece, step] of [
    [15, 4],
    [20, 34],
    [37, 9],
    [38, 24],
  ]) {
    assert.ok(locked(states[step - 1], piece))
    assert.equal(destinations(states[step - 1], piece).size, 0)
    assert.ok(!locked(states[step], piece))
  }
  assert.ok(!slide(initial, 3).canStep(25, 34))
  assert.ok(!slide(states[9], 0).canStep(43, 44))
  assert.ok(!slide(states[24], 0).canStep(105, 106))
  assert.equal(states[25].positions[38], 107)
  assert.ok(slide(states[25], 0).canStep(105, 106))
  assert.ok(!views(states[24].positions).flat().includes(106))
  // Once the sofa moves too, the camera can see the toy's old square.
  assert.ok(views(states[28].positions).flat().includes(106))
})

test('riding a tub beside either toy does not unlock it until Irina gets out', () => {
  for (const toy of [37, 38]) {
    // Set up an open bathroom with a toy one square past the end of the slide.
    const positions = initial.positions.slice()
    positions[0] = 27
    positions[31] = 19
    positions[16] = 20
    positions[17] = 11
    positions[toy] = 29
    const inside = drop(initial, positions)
    const tub = slide(inside, 15)
    assert.ok(tub.canStep(27, 28))
    const beside = drop(inside, tub.at(28))
    assert.ok(adjacent(beside.positions[0], beside.positions[toy]))
    assert.equal(toyAtReach(beside.positions, beside.positions[toy]), undefined)
    assert.ok(locked(beside, toy))
    const walk = slide(beside, 0)
    assert.ok(walk.canStep(28, 37) && walk.canStep(37, 38))
    const outside = drop(beside, walk.at(38))
    assert.equal(tubAt(outside.positions), undefined)
    assert.ok(!locked(outside, toy))
  }
})

test('every piece can be moved, including the kitchen fixtures and clothes rail', () => {
  const states = [
    ...play(route),
    ...play(toSonic + ' 0LLL 37LLL 3D 2D'),
    ...play('22D 23L 28L 24D 19R 25U 29RR 27D'),
  ]
  for (const [i, piece] of pieces.entries()) {
    assert.ok(
      states.some((state) => {
        const p = state.positions[i],
          move = slide(state, i)
        return directions.some(
          (d) => move.canStep(p, p + d) && !caught(move.at(p + d)),
        )
      }),
      piece.name,
    )
  }
})

test('walls and furniture block sight, but a visible square is still a legal move', () => {
  const { positions } = initial
  assert.ok(!caught(positions))
  assert.ok(!adjacent(18, 27))
  assert.ok(!adjacent(26, 27))
  assert.ok(!views(positions)[0].includes(27))
  assert.deepEqual(destinations(initial, 0).get(29), [29])
  const exposed = slide(initial, 0).at(29)
  assert.ok(caught(exposed))
  assert.deepEqual(returnHome(initial), initial)
  const moved = play('31RUL 12LL 30UL').at(-1)
  assert.ok(!caught(slide(moved, 0).at(29)))
})

test('a catch resets all pieces even when the starting square is clear', () => {
  const state = play(toSonic).at(-1)
  const home = returnHome(state)
  assert.deepEqual(home.positions, initial.positions)
  assert.equal(home.collected, 5)
  assert.ok(!locked(home, 15))
  assert.ok(!locked(home, 37))
  assert.ok(locked(home, 20))
  assert.ok(locked(home, 38))
  assert.equal(state.positions[0], 43)
})

test('uncovering Irina resets even the moved tubs and toys without losing discoveries', () => {
  const states = play(route).slice(0, 40)
  const { collected } = states.at(-1)
  const nightstand = slide(states.at(-1), 11)
  assert.ok(nightstand.canStep(93, 102))
  const exposed = nightstand.at(102)
  assert.ok(caught(exposed))
  const home = returnHome(states.at(-1))
  assert.deepEqual(home.positions, initial.positions)
  assert.ok(!caught(home.positions))
  assert.equal(home.collected, collected)
})
