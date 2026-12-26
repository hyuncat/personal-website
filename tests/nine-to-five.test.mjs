import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import test from 'node:test'
import { memories } from '../public/secret/s3/calendar/memories.js'
import nineToFive, {
  checkReply,
  solvedMeetings,
} from '../public/secret/s3/calendar/puzzles/nine-to-five.js'
import {
  meetings,
  renderCall,
} from '../public/secret/s3/calendar/puzzles/workday-meetings.js'
import {
  codeReview,
  reviewLinesCorrect,
} from '../public/secret/s3/calendar/puzzles/workday-review.js'
import {
  jonSettled,
  splitPayments,
} from '../public/secret/s3/calendar/puzzles/workday-ledger.js'
import {
  keypadStart,
  slide,
  keypadSolved,
  beam,
  roomStart,
  step,
} from '../public/secret/s3/calendar/puzzles/workday-games.js'
import { clean, fields } from '../public/secret/s3/calendar/ui.js'
import { connectCaptions } from '../public/secret/s3/calendar/puzzles/workday-captions.js'

const day = [
  'lion',
  'chess',
  'lightning',
  'rainbow',
  'oink',
  'grin',
  'lollipop',
]
const board = (progress) => nineToFive({ progress })
const call = (i) => renderCall(meetings[i], 'photo.png', '')

test('the preview completes every meeting but leaves the final puzzle playable', () => {
  const preview = solvedMeetings()
  const puzzle = board(preview)
  assert.ok(puzzle.verify())
  assert.equal(puzzle.work.match(/class="day-guest"/g).length, meetings.length)
  assert.equal(preview.done, undefined)
  assert.equal(preview.guess, undefined)
  const password = puzzle.answerField(fields(preview).box)
  assert.match(password, /<label for="workday-password">Password:<\/label>/)
  assert.match(password, /id="workday-password"/)
  assert.match(password, /value="" placeholder=""/)
  assert.doesNotMatch(password, /·|maxlength|size=/)

  preview.schedule[0] = null
  delete preview.meetingLog.chess
  assert.equal(puzzle.verify(), false)
  assert.ok(board(solvedMeetings()).verify())
})

test('solved appointments contain the full clues without a separate answer list', () => {
  const progress = { done: true, caption0: 'HORSESHOE' }
  const puzzle = board(progress)
  assert.ok(puzzle.verify())
  assert.deepEqual(progress.schedule, day)
  assert.doesNotMatch(puzzle.work, /HORSESHOE|meeting.log/i)
  assert.equal(puzzle.controls, '')
  const times = [...puzzle.work.matchAll(/class="day-time">([^<]+)/g)]
  assert.deepEqual(
    times.map((m) => m[1]),
    ['9 AM', '10 AM', '11 AM', '12 PM', '1 PM', '2 PM', '3 PM', '4 PM', '5 PM'],
  )
  const answers = [...puzzle.work.matchAll(/class="day-guest">✓ ([^<]+)/g)].map(
    ([, answer]) => clean(answer),
  )
  assert.equal(answers.length, 7)
  assert.ok(answers.every((answer) => answer.length === 9))
  assert.equal(answers.map((answer) => answer[4]).join(''), memories[5].answer)
  assert.match(puzzle.work, /✓ ROAR TO PIG/)
})

test('profiles stay anonymous, each call uses the chosen photo and no hints are shown', () => {
  const puzzle = board({})
  const { work } = puzzle
  const tray = work.match(/<aside.*?<\/aside>/s)[0]
  assert.match(
    tray,
    /<\/div>\s*<div class="day-tip"[^>]*>Drag a guest to a meeting or choose one during the call\.<\/div>\s*<\/aside>/,
  )
  assert.doesNotMatch(tray, /Erika|Winston|Andrew|Kevin|“/i)
  assert.doesNotMatch(work, /\b(?:rod|jetski|toilet|kevin|cash)\b|day-guest/i)
  assert.match(work, /Check-in with Erika/)
  assert.match(work, /Project onboarding with Winston/)
  assert.match(work, /Sync with Andrew/)
  assert.ok(
    work.includes(
      'class="day-detail day-url">https://urldefense.com/v3/__https://zoom.us/j/…',
    ),
  )
  assert.match(work, /Venmo/)
  assert.equal(puzzle.hints, undefined)
  assert.equal(puzzle.submitLabel, 'Log out')
  assert.doesNotMatch(puzzle.controls, /check/i)
  assert.match(work, /id="call-send">Send/)
  assert.doesNotMatch(work, />Finish</)
  const self = '/secret/s3/calendar/art/workday/jeff.png'
  assert.ok(existsSync(new URL(`../public${self}`, import.meta.url)))
  assert.ok(!tray.includes(self))
  for (const [i, id] of day.entries()) {
    assert.ok(call(i).includes(`src="${self}"`))
    assert.match(call(i), /Jeff \(You\)/)
    assert.equal(call(i).includes('class="shared-screen"'), i !== 0 && i !== 4)
    assert.equal(call(i).includes('class="live-captions"'), i === 0)
    assert.equal(call(i).match(/src="photo.png"/g).length, i === 0 ? 2 : 1)
    const image = `/secret/s3/calendar/art/workday/${id}.png`
    assert.ok(tray.includes(`src="${image}"`))
    assert.ok(existsSync(new URL(`../public${image}`, import.meta.url)))
    assert.match(call(i), /class="call-video"/)
    assert.match(call(i), /src="photo.png"/)
    assert.doesNotMatch(call(i), /<details|\bhints?\b/i)
    assert.ok(!work.includes(meetings[i].answer))
  }
})

test('the call picker shows the same portraits and locked guests as the calendar', () => {
  const { work } = board({
    schedule: [...day],
    meetingLog: { lightning: 'COPY PASTE' },
  })
  const tray = work.match(/<aside.*?<\/aside>/s)[0]
  const viewer = work.match(/<dialog id="photo-viewer".*?<\/dialog>/s)[0]
  const portraits = (panel) =>
    [...panel.matchAll(/class="contact" data-guest="([^"]+)"([^>]*)>/g)].map(
      ([, id, attrs]) => [id, attrs.includes('disabled')],
    )
  assert.equal(portraits(viewer).length, day.length)
  assert.deepEqual(portraits(viewer), portraits(tray))
  assert.match(viewer, /id="guest-profile" hidden/)
  assert.match(viewer, /aria-label="Back to guests"/)
  assert.match(viewer, /id="guest-confirm">Confirm guest<\/button>/)
})

test('each typo in Winston’s draft has one unique cut and the cuts spell the answer', () => {
  const html = call(1)
  assert.equal(meetings[1].clue, undefined)
  assert.doesNotMatch(
    html,
    /species|chess|nerd|moves|initials|highlights|<input/i,
  )
  const words = [...html.matchAll(/class="typo">(\w+)<\/button>/g)].map(
    ([, word]) => word,
  )
  const fixes = 'coffee hall every sit starts clock leave upside binding'.split(
    ' ',
  )
  assert.equal(words.length, fixes.length)
  assert.equal(words.map((word) => word[0]).join(''), 'chessclub')
  const cuts = words.map((word, i) => {
    const matches = [...word].filter(
      (_, j) => word.slice(0, j) + word.slice(j + 1) === fixes[i],
    )
    assert.equal(matches.length, 1, word)
    return matches[0]
  })
  assert.equal(clean(cuts.join('')), clean(meetings[1].answer))
  assert.equal(meetings[1].answer, 'NERD MOVES')
})

test('a completed onboarding call stays solved after the glossary change', () => {
  const progress = {
    schedule: [...day],
    meetingLog: { chess: 'TEAMMATES' },
  }
  assert.match(board(progress).work, /✓ NERD MOVES/)
})

test('until a guest joins, Jeff is alone and every message echoes', () => {
  for (const meeting of meetings) {
    const html = renderCall(meeting, null)
    assert.deepEqual(html.match(/<figcaption>.*?<\/figcaption>/g), [
      '<figcaption>Jeff (You)</figcaption>',
    ])
    assert.match(html, /You’re the only one here\./)
    assert.match(html, /class="chat-reply" role="status"/)
    assert.doesNotMatch(
      html,
      /shared-screen|live-captions|chat-sender|chat-followup/,
    )
    if (meeting.clue) assert.ok(!html.includes(meeting.clue))
    for (const reply of [meeting.answer, 'hello', 'foul aroma']) {
      assert.equal(checkReply(meeting, null, reply), 'Your message echoes...')
    }
  }
})

test('Jetski asks Jeff to review tool access when a guest joins', () => {
  const empty = board({}).work
  assert.equal(empty.match(/class="start-call"[^>]*dialog"\s*>/g).length, 7)
  const html = call(2)
  assert.equal(meetings[2].title, '1-on-1 code review')
  assert.match(empty, /1-on-1 code review[\s\S]*A bug in your first CL/)
  assert.doesNotMatch(empty, /Antigravity|Jetski/i)
  assert.match(html, /<figcaption>Jetski<\/figcaption>/)
  assert.match(html, /viewing Jetski’s screen/)
  assert.match(html, /tool_access\.cc/)
  assert.match(html, /Graph::Reaches/)
  assert.match(html, /\.grants = \{/)
  assert.match(
    html,
    /class="call-chat".*Jetski.*read_file and run_command shouldn’t have access to each other.*flag the lines/s,
  )
  assert.doesNotMatch(
    html,
    /Antigravity|cluster|\bmy\b|send_message|strongly connected components|test fails/i,
  )
  assert.equal(html.match(/data-line=/g).length, 23)
  assert.equal(html.match(/aria-label="Flag line /g).length, 23)
  assert.doesNotMatch(
    html,
    /two|both|pair|undirected|editor commands|macro|select a step|review-log|⌘|shortcut/i,
  )
  assert.ok(!meetings[2].autoReply)
  assert.doesNotMatch(
    html,
    /copy ?paste|bolt|lightning|paws|sparks|OAT|MILK|undefined/i,
  )
  assert.doesNotMatch(empty, /sparks flying/i)
  const saved = { schedule: [...day], meetingLog: { lightning: 'COPY PASTE' } }
  const puzzle = board(saved)
  assert.match(
    puzzle.work,
    /1-on-1 code review.*A bug in your first CL.*✓ COPY PASTE/s,
  )
  assert.doesNotMatch(puzzle.work, /sparks flying/i)
  assert.equal(puzzle.verify(), false)
})

test('a correct reply must be sent to the right guest in that call', () => {
  for (const meeting of meetings) {
    assert.equal(
      checkReply(meeting, meeting.guest, meeting.answer.toLowerCase()),
      '',
    )
    for (const id of day) {
      if (id === meeting.guest) continue
      assert.equal(
        checkReply(meeting, id, meeting.answer),
        "What? That's out of my scope.",
      )
      assert.equal(
        checkReply(meeting, id, 'no'),
        checkReply(meeting, meeting.guest, 'no'),
      )
      assert.equal(
        checkReply(meeting, id, 'no'),
        meeting.wrongReply ?? 'That doesn’t fit. Check your answer.',
      )
    }
  }
})

test('a solved pair cannot be removed, moved, or displaced by another guest', () => {
  const saved = { schedule: [...day], meetingLog: { lightning: 'COPY PASTE' } }
  const { work, assign } = board(saved)
  assert.match(
    work,
    /class="appointment" data-event="2" data-guest="lightning" disabled/,
  )
  assert.match(work, /class="contact" data-guest="lightning"[^>]*disabled/)
  assert.equal(assign('lightning', null), false)
  assert.equal(assign('lightning', 0), false)
  assert.equal(assign('grin', 2), false)
  assert.deepEqual(saved.schedule, day)
  assert.equal(assign('grin', 0), true)
  assert.equal(saved.schedule[5], 'lion')
  assert.equal(saved.schedule[0], 'grin')
  assert.equal(assign('grin', null), true)
  assert.equal(assign('grin', 2), false)
  assert.equal(saved.schedule[2], 'lightning')
})

test('old displaced answers remain drafts until sent with the right guest', () => {
  const saved = solvedMeetings()
  saved.schedule[2] = null
  const puzzle = board(saved)
  assert.equal(saved.drafts.lightning, 'COPY PASTE')
  assert.equal(puzzle.assign('lightning', 2), true)
  assert.equal(puzzle.verify(), false)
  assert.equal(board(saved).verify(), false)
  assert.equal(saved.meetingLog.lightning, undefined)
})

test('the graph review accepts only the misplaced block, in any order', () => {
  for (const reply of ['12,13', '13 12', 'lines 12 and 13', 'L13 & L12']) {
    assert.equal(reviewLinesCorrect(reply), true, reply)
  }
  for (const reply of [
    '12',
    '13',
    '13 13',
    '9, 10',
    '11,12',
    '13,14',
    '9 10 12 13',
    '12,13,12',
    '1213',
    'COPY PASTE',
  ]) {
    assert.equal(reviewLinesCorrect(reply), false, reply)
  }
})

const reviewText = (fixed) =>
  codeReview(fixed)
    .replaceAll(/<(?:[^">]|"[^"]*")*>/g, '')
    .replaceAll('&quot;', '"')
    .replaceAll('&lt;', '<')
    .replaceAll('&amp;', '&')

test('the original and the faulty duplicate are both visible before the single-file diff', () => {
  const source = reviewText(false).trim().split('\n')
  const after = reviewText(true)
  const original = source.slice(8, 10)
  assert.equal(source[7].trim(), 'if (fwd) {')
  assert.equal(source[10].trim(), '} else {')
  assert.deepEqual(
    original.map((line) => line.trim()),
    ['if (seen.contains(u))', 'step.insert(v);'],
  )
  assert.deepEqual(source.slice(11, 13), original)
  assert.deepEqual(
    after.match(/^−.+$/gm).map((line) => line.slice(1)),
    original,
  )
  assert.deepEqual(after.match(/^\+.+$/gm), [
    '+        if (seen.contains(v))',
    '+          step.insert(u);',
  ])
  const flagged = [
    ...codeReview(true).matchAll(/data-line="(\d+)" class="removed"/g),
  ].map(([, number]) => number)
  assert.ok(reviewLinesCorrect(flagged.join(', ')))
  assert.equal(
    meetings[2].followUp,
    "Whew, that fix sent some sparks flying. What could've caused this bug?",
  )
  assert.doesNotMatch(meetings[2].placeholder, /editor|commands/i)
  for (const n of [9, 10])
    assert.ok(codeReview(true).includes(`data-line="${n}" class=""`))
  assert.doesNotMatch(after, /copy ?paste|sparks|⌘|undirected|\.cc/i)
  assert.doesNotMatch(codeReview(true), /<button/)
})

test('the failed test points to the assertion and passes after the review', () => {
  const before = reviewText(false)
  const after = reviewText(true)
  assert.match(before, /ToolAccess\.BlocksIndirectAccess\s+FAILED/)
  assert.match(before, /TEST\(ToolAccess, BlocksIndirectAccess\)/)
  assert.match(before, /EXPECT_TRUE\(blocked\);/)
  assert.match(before, /Value of: blocked\s+Actual: false\s+Expected: true/)
  assert.match(after, /ToolAccess\.BlocksIndirectAccess\s+PASSED/)
  assert.match(after, /Blocked\s+read_file → edit_file → run_command/)
  assert.doesNotMatch(after, /FAILED|Actual: false/)
})

test('the indirect access slips through until the reverse search is fully fixed', () => {
  const source = reviewText(false)
  const grants = [...source.matchAll(/\{"([a-z_]+)", "([a-z_]+)"\}/g)].map(
    ([, from, to]) => [from, to],
  )
  assert.match(source, /blocked = g\.Reaches\(a, b\) \|\|\s+g\.Reaches\(b, a\)/)

  function reaches(src, dst, fixCheck, fixStep) {
    const left = new Set([src])
    const right = new Set([dst])
    for (;;) {
      const forward = left.size <= right.size
      const seen = forward ? left : right
      const step = new Set()
      for (const [u, v] of grants) {
        if (seen.has(forward || !fixCheck ? u : v))
          step.add(forward || !fixStep ? v : u)
      }
      const before = seen.size
      for (const tool of step) seen.add(tool)
      if (!left.isDisjointFrom(right)) return true
      if (seen.size === before) return false
    }
  }

  for (const fixCheck of [false, true]) {
    for (const fixStep of [false, true]) {
      assert.equal(
        reaches('read_file', 'run_command', fixCheck, fixStep),
        fixCheck && fixStep,
      )
      assert.equal(
        reaches('run_command', 'read_file', fixCheck, fixStep),
        false,
      )
    }
  }
  assert.equal(reaches('edit_file', 'run_command', true, true), true)
  assert.equal(reaches('write_file', 'run_command', true, true), false)
})

test('Rod gives the clue in the call and only Jon’s amounts can be edited', () => {
  const [sheet, chat] = call(5).split('<section class="call-chat"')
  assert.match(sheet, /<figcaption>Rod<\/figcaption>/)
  assert.match(sheet, /viewing Rod’s screen/)
  assert.doesNotMatch(sheet, /see energy|rearrange|formula|ƒx|guest/i)
  assert.match(chat, /chat-sender.*Rod.*Jon kept telling me.*“see energy”/s)
  assert.match(chat, /Can you help settle our accounts\?/)
  assert.equal(
    meetings[5].earlyReply,
    "What does that have to do with settling Jon's balance?",
  )
  assert.equal(meetings[5].followUp, 'I see now. So what do you owe me?')
  assert.doesNotMatch(chat, /green eyes|owe me|say cheese|settling Jon/i)
  assert.deepEqual(
    [...sheet.matchAll(/<th scope="col">(\w+)<\/th>/g)].map(([, name]) => name),
    ['Total', 'Rod', 'Jon', 'Jeff'],
  )
  const inputs = [...sheet.matchAll(/<input[^>]+>/g)]
  assert.equal(inputs.length, 9)
  for (const [i, [input]] of inputs.entries()) {
    assert.ok(input.includes('Jon, rehearsal ' + (i + 1)))
    assert.match(input, /inputmode="numeric"/)
    assert.doesNotMatch(input, /value=|placeholder=/)
  }
  assert.equal(sheet.match(/<td class="balance"><\/td>/g).length, 9)
})

test('Jeff’s balances track every entry, but only Jon’s full anagram settles the bill', () => {
  const html = call(5)
  const rows = [...html.matchAll(/<td>(\d+)<\/td><td>(\d+)<\/td>/g)]
  const decode = (values) =>
    values.map((n) => String.fromCharCode(64 + Number(n))).join('')
  assert.equal(decode(rows.map((row) => row[2])), 'REARRANGE')
  const jon = [7, 18, 5, 5, 14, 5, 25, 5, 19]
  const clue = clean(meetings[5].clue.match(/“(.+?)”/)[1])
  assert.deepEqual([...decode(jon)].sort(), [...clue].sort())
  assert.equal(jonSettled(), false)
  assert.deepEqual(splitPayments([]), Array(9).fill(null))
  assert.deepEqual(splitPayments(['0', '19', '', '10']).slice(0, 4), [
    26,
    0,
    null,
    -2,
  ])
  const balances = splitPayments(jon.map(String))
  assert.ok(jonSettled(jon.map(String)))
  for (const i of jon.keys()) {
    const cleared = jon.with(i, '')
    const wrong = jon.with(i, jon[i] + 1)
    assert.equal(jonSettled(cleared), false)
    assert.equal(jonSettled(wrong), false)
    assert.deepEqual(splitPayments(cleared), balances.with(i, null))
    assert.deepEqual(splitPayments(wrong), balances.with(i, balances[i] - 1))
  }
  assert.deepEqual(
    balances,
    rows.map(([, total, rod], i) => total - rod - jon[i]),
  )
  assert.equal(decode(balances), clean(meetings[5].answer))
})

test('Private sync starts with the guest’s request and a numbered rainbow lock', () => {
  const html = call(3)
  assert.match(
    html,
    /class="call-chat".*Guest.*Can you unlock the door to the meeting room\? The keys got all shuffled\./s,
  )
  assert.doesNotMatch(html, /biohazard|fowl|aroma|chicken|smells off/i)
  const photo = '/secret/s3/calendar/art/workday/restroom.png'
  assert.ok(existsSync(new URL(`../public${photo}`, import.meta.url)))
  assert.ok(html.includes(`src="${photo}"`))
  assert.match(
    html,
    /<img class="restroom-photo"[^>]+>\s*<div class="lock-view">/,
  )
  assert.doesNotMatch(html, /door-scene|door-panel|door-lock/)
  const colors = new Map(
    [...html.matchAll(/data-key="(\d)" data-band="(\w+)"/g)].map(
      ([, c, band]) => [c, band],
    ),
  )
  assert.equal(colors.size, 9)
  assert.deepEqual(
    [...'123456789'].map((c) => colors.get(c)),
    ['red', 'red', 'yellow', 'yellow', 'cyan', 'cyan', 'cyan', 'blue', 'blue'],
  )
})

test('Private sync preserves saved slides and unlocks a separate chicken riddle', () => {
  assert.deepEqual(
    meetings.filter((m) => m.muted),
    [meetings[3]],
  )
  assert.match(call(3), /Guest.*Muted/)
  assert.equal(slide(keypadStart, 0), keypadStart)
  assert.equal(slide(keypadStart, 9), keypadStart)
  assert.equal(slide('12_3456789', 3), '12_3456789')
  assert.equal(slide('12_3456789', -1), '12_3456789')
  let state = keypadStart
  for (const from of [1, 2, 5, 8, 7, 6, 3, 4, 7, 6, 3, 0, 1, 4, 7, 9]) {
    const prev = state
    assert.equal(keypadSolved(prev), false)
    state = slide(prev, from)
    assert.notEqual(state, prev)
    assert.equal(slide(state, prev.indexOf('_')), prev)
  }
  assert.equal(state, '123456789_')
  assert.equal(keypadSolved(state), true)
  const meeting = meetings[3]
  assert.equal(meeting.followUp, 'Something smells off here... what is it?')
  assert.equal(meeting.placeholder, undefined)
  assert.equal(meeting.answer.replace(/[A-Z]/g, '·'), '···· ·····')
  assert.equal(checkReply(meeting, 'rainbow', 'fowl aroma'), '')
  for (const reply of ['foul aroma', 'FOULAROMA', '123456789', 'biohazard']) {
    assert.equal(
      checkReply(meeting, 'rainbow', reply),
      "Hmm.. I wouldn't say that.",
    )
  }
})

test('a completed Private sync keeps its place in the final password', () => {
  const progress = solvedMeetings()
  progress.meetingLog.rainbow = 'BIOHAZARD'
  const puzzle = board(progress)
  assert.equal(puzzle.verify(), true)
  assert.match(puzzle.work, /✓ FOWL AROMA/)
  assert.doesNotMatch(puzzle.work, /BIOHAZARD/)
})

test('the original beam puzzle unlocks a spreadsheet formula', () => {
  const html = call(6)
  assert.match(html, /class="unlocked" hidden/)
  assert.equal(html.match(/class="mirror">\//g).length, 2)
  assert.equal(html.match(/>#<\/text>/g).length, 2)
  assert.match(html, /<text>\*<\/text>/)
  assert.doesNotMatch(html, /material-icons|<polyline/)
  assert.match(html, /Project Crossroads/)
  assert.match(html, /Wanna play a game\?/)
  assert.doesNotMatch(html, /species|brim|lollipop|bird|beam-letters/i)
  for (const answer of [meetings[6].answer, ...meetings[6].previousAnswers])
    assert.ok(!html.toUpperCase().includes(answer))
  assert.deepEqual(beam(roomStart), [45, 46, 47, 48, 39, 30, 21, 12])
  assert.equal(step(roomStart, 'l').player, 37)
  const shore = step(roomStart, 'l')
  assert.equal(step(shore, 'l'), shore)
  const blocked = step(step(step(roomStart, 'd'), 'r'), 'r')
  assert.equal(step(blocked, 'r'), blocked)
  let room = roomStart
  for (const direction of 'druuurrurrddlurull') {
    assert.notEqual(beam(room).at(-1), 17)
    const prev = room
    room = step(prev, direction)
    assert.notEqual(room, prev)
  }
  assert.deepEqual(
    beam(room),
    [45, 46, 47, 48, 49, 40, 31, 22, 13, 14, 15, 16, 17],
  )
  const alternate = [...'drrluuurrurrddlurul'].reduce(step, roomStart)
  assert.equal(beam(alternate).at(-1), 17)
})

test('the 4 PM appointment uses the same HAPPY FEET answer as the Crossroads formula', () => {
  const html = call(6)
  const formula = html
    .match(/<code class="unlocked" hidden>(.+?)<\/code>/)[1]
    .replaceAll(/<[^>]+>/g, '')
    .replaceAll('&amp;', '&')
  const entries = new Map(
    [
      ...html.matchAll(
        /<text data-cell="([A-I][1-7])"[^>]*>([A-Z ]+)<\/text>/g,
      ),
    ].map(([, ref, value]) => [ref, value]),
  )
  const result = formula
    .slice(1)
    .split('&')
    .map((term) => {
      if (term === '" "') return ' '
      const [, side, ref, n] = term.match(/^(LEFT|RIGHT)\(([A-I][1-7]),(\d)\)$/)
      const value = entries.get(ref)
      return side === 'LEFT'
        ? value.slice(0, Number(n))
        : value.slice(-Number(n))
    })
    .join('')
  assert.equal(result, meetings[6].answer)
  assert.equal(result, 'HAPPY FEET')
  assert.match(board(solvedMeetings()).work, /4 PM<\/span>.*?✓ HAPPY FEET/s)
})

test('a completed Crossroads call stays solved after answer changes', () => {
  for (const lollipop of meetings[6].previousAnswers) {
    const progress = { schedule: [...day], meetingLog: { lollipop } }
    const puzzle = board(progress)
    assert.equal(progress.meetingLog.lollipop, meetings[6].answer)
    assert.match(puzzle.work, /✓ HAPPY FEET/)
  }
})

test('all four of Erika’s partial spellings are needed to identify one offsite', () => {
  const html = call(0)
  assert.match(html, /Poor connection/)
  const dialogue = html.replace(/<[^>]+>/g, '')
  assert.ok(dialogue.includes("where we're.. goi.... team offsi..?"))
  assert.ok(dialogue.includes("...get that? Okay I'll spell it ag..."))
  assert.ok(dialogue.includes('...Jeff? ...Am I froz... or are you thinki...?'))
  assert.doesNotMatch(
    html,
    /pride rock|lionesses|echo|room name|caption-clips/i,
  )

  const lines = [
    ...html.matchAll(/<dt>Erika · (\w+)<\/dt><dd>([A-Z ]+)<\/dd>/g),
  ]
  assert.deepEqual(
    lines.map(([, device]) => device),
    ['Laptop', 'Phone', 'Laptop', 'Phone'],
  )
  const fragments = lines.map(([, , letters]) => clean(letters))
  assert.deepEqual(fragments, ['PRERK', 'RIDOC', 'DERO', 'IECK'])

  // A shortest spelling must advance at least one caption with each letter.
  // A solution shorter than nine would also make the puzzle ambiguous.
  function spellings(left, prefix = '') {
    if (left.every((line) => !line)) return [prefix]
    if (prefix.length === 9) return []
    const next = new Set(left.filter(Boolean).map((line) => line[0]))
    return [...next].flatMap((letter) =>
      spellings(
        left.map((line) => (line[0] === letter ? line.slice(1) : line)),
        prefix + letter,
      ),
    )
  }
  assert.equal(meetings[0].answer, 'PRIDE ROCK')
  assert.deepEqual(spellings(fragments), [clean(meetings[0].answer)])
  for (const i of fragments.keys()) {
    assert.ok(spellings(fragments.toSpliced(i, 1)).length > 1)
  }
})

test('Erika waits 15 seconds, types slower dots and remembers only the finished line', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const original = globalThis.matchMedia
  globalThis.matchMedia = () => ({ matches: false })
  t.after(() => {
    if (original) globalThis.matchMedia = original
    else delete globalThis.matchMedia
  })
  const text = call(0).match(/class="caption-followup"[^>]*>([^<]+)/)[1]
  const progress = {}
  const changed = t.mock.fn()
  const dialog = new EventTarget()
  dialog.open = true
  function join(save) {
    const line = { textContent: text, dataset: {}, isConnected: true }
    dialog.querySelector = () => line
    connectCaptions(dialog, save, changed)
    return line
  }

  const first = join(progress)
  t.mock.timers.tick(14999)
  assert.equal(first.textContent, '')
  t.mock.timers.tick(1)
  assert.equal(first.textContent, '.')
  t.mock.timers.tick(65)
  assert.equal(first.textContent, '.')
  t.mock.timers.tick(45)
  assert.equal(first.textContent, '..')
  dialog.dispatchEvent(new Event('close'))
  t.mock.timers.tick(1000)
  assert.equal(first.textContent, '..')
  assert.equal(changed.mock.callCount(), 0)

  const second = join(progress)
  assert.equal(second.textContent, '')
  t.mock.timers.tick(15000)
  for (let i = 1; i < text.length; i++) {
    assert.equal(second.textContent, text.slice(0, i))
    const last = text[i - 1]
    t.mock.timers.tick(last === '.' ? 110 : last === '?' ? 450 : 65)
  }
  assert.equal(second.textContent, text)
  assert.equal(changed.mock.callCount(), 1)
  assert.equal(join(structuredClone(progress)).textContent, text)
})

test('Erika keeps completed check-ins from both earlier puzzles', () => {
  for (const lion of ['LIONESSES', 'PRIDE ROCK']) {
    const progress = { schedule: [...day], meetingLog: { lion } }
    assert.match(board(progress).work, /✓ PRIDE ROCK/)
    assert.equal(progress.meetingLog.lion, meetings[0].answer)
  }
})

test('Andrew’s Zoom call shows only the two friends and accepts roar in any case', () => {
  const html = call(4)
  assert.equal(meetings[4].platform, 'zoom')
  assert.equal(meetings[4].clue, undefined)
  assert.equal(html.match(/<figure/g).length, 2)
  assert.match(html, /<figcaption>Andrew<\/figcaption>/)
  assert.match(html, /<figcaption>Jeff \(You\)<\/figcaption>/)
  assert.doesNotMatch(
    html,
    /shared-screen|presenting|call-chat|live-captions|<p>|roar/i,
  )
  for (const reply of ['roar', 'ROAR', 'RoAr'])
    assert.equal(clean(reply), meetings[4].answer)
})

test('partial meetings survive a reload and old or invalid placements reset safely', () => {
  const saved = {
    schedule: ['lion', null, null, null, null, 'grin', null],
    meetingLog: { lion: meetings[0].answer },
    drafts: { grin: 'SAY' },
  }
  const reloaded = JSON.parse(JSON.stringify(saved))
  const puzzle = board(reloaded)
  assert.equal(puzzle.verify(), false)
  assert.deepEqual(reloaded, saved)
  assert.equal(puzzle.work.match(/class="day-guest"/g).length, 1)
  for (const schedule of [
    [...day, ...Array(7).fill(null)],
    day.with(0, 'grin'),
    day.with(1, 'beach'),
    day.slice(1),
    undefined,
  ]) {
    const progress = { schedule }
    assert.equal(board(progress).verify(), false)
    assert.deepEqual(progress.schedule, Array(7).fill(null))
  }
})

test('log out requires both correct placements and every individual solve', () => {
  const progress = { schedule: [...day] }
  const puzzle = board(progress)
  assert.equal(puzzle.verify(), false)
  for (const { guest, answer } of meetings) progress.meetingLog[guest] = answer
  assert.ok(puzzle.verify())
  progress.schedule.reverse()
  assert.equal(puzzle.verify(), false)
  progress.schedule.reverse()
  assert.ok(puzzle.verify())
  delete progress.meetingLog.lion
  assert.equal(puzzle.verify(), false)
})
