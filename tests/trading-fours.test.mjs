import assert from 'node:assert/strict'
import test from 'node:test'
import {
  linerNotes,
  restoreMusicBox,
} from '../public/secret/s3/calendar/puzzles/jazz.js'
import { memories } from '../public/secret/s3/calendar/memories.js'
import {
  capacity,
  keys,
  matches,
  melody,
  rhythm,
  staff,
} from '../public/secret/s3/calendar/puzzles/score.js'

// MIDI pitches, independently read from the four bars.
const phrase = [
  [78, 67, 71, 78, 77, 67, 71, 67],
  [76, 67, 71, 76, 74, 67, 71, 67],
  [69, 66, 74, 66, 72, 71, 69, 67],
  [67, 62, 67, 71, 76],
].flat()

const { note, letterIndex, answer } = memories[4]
const words = note.split(/\s+/)
const pins = linerNotes(note, letterIndex)

test('the Music Box starts blank, even after an old save auto-unlocked it', () => {
  for (const saved of [
    undefined,
    { done: true },
    { notes: phrase },
    { done: true, notes: phrase },
  ]) {
    const progress = restoreMusicBox(saved)
    assert.equal(progress.done, false)
    assert.deepEqual(progress.notes, [])
  }
})

test('the Music Box keeps work in progress and restores new wins only', () => {
  const notes = phrase.slice(0, -1)
  const progress = restoreMusicBox({ notes, instrument: 'Violin' })
  assert.deepEqual(progress.notes, notes)
  assert.equal(progress.instrument, 'Violin')
  assert.equal(progress.done, false)
  progress.notes = phrase
  assert.equal(restoreMusicBox(progress).done, false)
  progress.done = true
  assert.equal(restoreMusicBox(progress).done, true)
})

test('the message lines up with the written score and its indexed letters spell the answer', () => {
  assert.equal(words.length, melody.length)
  assert.deepEqual(
    [...pins.keys()].map((i) => words[i]),
    ['sharing', 'brought', 'with'],
  )
  assert.deepEqual(
    [...pins.values()].map((group) => group.map(Number).join('')),
    ['0000001', '0110000', '1011'],
  )
  const letters = [...pins].flatMap(([i, holes]) =>
    holes.map((filled, j) => (filled ? words[i][j] : '')),
  )
  assert.equal(letters.join('').toUpperCase(), answer)
})

test('the unlocked score keeps the three violet clues without revealing letters', () => {
  for (const compact of [false, true]) {
    const html = staff(phrase, -1, false, compact, { accents: pins })
    assert.doesNotMatch(html, /<text |2·3|1·3·4|WTH/)
    assert.equal(html.match(/violet notehead/g).length, 3)
    assert.deepEqual(
      [...html.matchAll(/class="scored marked" data-index="(\d+)"/g)].map(
        (m) => +m[1],
      ),
      [3, 12, 19],
    )
    assert.doesNotMatch(staff(phrase, -1, true, compact), /<text |marked/)
  }
})

test('free play uses all four measures, including repeated notes and the last four eighths', () => {
  assert.equal(capacity(true), 32)
  assert.equal(capacity(false), phrase.length)
  const draft = Array(32).fill(60)
  assert.deepEqual(rhythm(draft, true), Array(32).fill(1))
  assert.equal(rhythm(draft.slice(0, 29), true).at(-1), 1)
  for (const compact of [false, true]) {
    const render = (n) =>
      staff(draft.slice(0, n), -1, true, compact, { freePlay: true })
    assert.match(render(31), /class="cursor"/)
    assert.doesNotMatch(render(32), /class="cursor"|hollow|marked|<text /)
    assert.equal(render(32).match(/data-index=/g).length, 32)
  }
})

test('the exact pitches and octaves unlock the box', () => {
  assert.ok(phrase.every((pitch) => keys.some((key) => key.pitch === pitch)))
  assert.ok(matches(phrase))
  assert.ok(!matches(phrase.slice(0, -1)))
  assert.ok(!matches([...phrase, 76]))
  assert.ok(!matches(phrase.with(4, 78))) // F natural after F sharp
  assert.ok(!matches(phrase.with(28, 64))) // wrong octave
  for (const [i, pitch] of phrase.entries()) {
    assert.ok(!matches(phrase.with(i, pitch - 1)))
  }
})

test('the tie and final half note fill four bars of four-four', () => {
  const lengths = rhythm(phrase)
  assert.deepEqual(lengths.slice(23), [2, 0, 1, 1, 1, 4])
  assert.equal(
    lengths.reduce((a, b) => a + b),
    32,
  )
  assert.equal(rhythm(phrase.slice(0, 24)).at(-1), 1)
  assert.deepEqual(rhythm(phrase.with(24, 68)).slice(23, 25), [1, 1])
})

test('the same score fits one or two lines without exposing any notes up front', () => {
  for (const compact of [false, true]) {
    const blank = staff([], -1, true, compact)
    assert.doesNotMatch(blank, /data-index|Ballad|For Lovers/i)
    const full = staff(phrase, -1, false, compact)
    assert.equal(full.match(/<svg /g).length, compact ? 2 : 1)
    assert.equal(full.match(/data-index=/g).length, 29)
    assert.equal(full.match(/class="hollow"/g).length, 1)
  }
})
