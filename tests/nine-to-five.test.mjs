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
import { clean } from '../public/secret/s3/calendar/ui.js'
import { simulateNotifications } from '../public/secret/s3/calendar/puzzles/workday-notifications.js'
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
  const dialog = puzzle.work.match(
    /<dialog id="logout-dialog".*?<\/dialog>/s,
  )[0]
  assert.match(dialog, /<time datetime="17:00">5:00 PM<\/time>/)
  assert.match(dialog, /Time to log out.*How were your meetings today\?/s)
  assert.match(dialog, /aria-label="Back to meetings"/)
  assert.match(dialog, /<label for="workday-password">Password<\/label>/)
  assert.match(dialog, /id="workday-password" type="password"/)
  assert.match(dialog, /type="submit" aria-label="Log out">\s*<svg/)
  assert.doesNotMatch(dialog, /·|maxlength|size=|value=/)
  assert.ok(!dialog.includes(memories[5].answer))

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
  assert.match(puzzle.work, /<aside.*id="workday-logout".*Log out.*<\/aside>/s)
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

test('every solved appointment keeps its original calendar title and caption', () => {
  const captions = (progress) =>
    [
      ...board(progress).work.matchAll(
        /class="day-title">([^<]+)<\/span>\s*<span class="day-detail[^"]*">([^<]+)/g,
      ),
    ].map(([, title, detail]) => [title, detail])
  const original = captions({})
  assert.equal(original.length, 7)
  assert.deepEqual(original[3], ['Private sync', 'Do not disturb'])
  assert.deepEqual(captions(solvedMeetings()), original)
  assert.deepEqual(captions({ done: true }), original)
})

test('profiles stay anonymous, each call uses the chosen photo and no hints are shown', () => {
  const puzzle = board({})
  const { work } = puzzle
  const tray = work.match(/<aside.*?<\/aside>/s)[0]
  assert.match(
    tray,
    /<div class="day-tip"[^>]*>Drag a guest to a meeting\.<\/div>/,
  )
  assert.match(tray, /id="workday-logout"[^>]* hidden>Log out<\/button>/)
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
  assert.doesNotMatch(work, /Check my work/)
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
  assert.match(viewer, /id="guest-remove" hidden>Remove guest<\/button>/)
})

test('Winston shares the incident and keeps his follow-up out of the initial call', () => {
  const html = call(1)
  const meeting = meetings[1]
  assert.equal(meeting.detail, 'Deep dive into last quarter’s notification bug')
  assert.equal(
    meeting.clue,
    'Last quarter, our onboarding system would sometimes send new hires welcome emails from the wrong buddy. Can you find out what caused the bug?',
  )
  assert.ok(html.includes(meeting.clue))
  assert.ok(
    html.includes(
      "Last quarter, one batch of welcome emails were sent to John, Berj, and Mina. John and Berj were accidentally sent emails from the wrong buddy. Mina's was correct.",
    ),
  )
  assert.match(html, /Employee notifications · Design doc/)
  assert.equal(
    meeting.followUp,
    'Yeah, that was it. Which function caused the issue?',
  )
  assert.ok(!html.includes(meeting.followUp))
  assert.equal(meeting.answer, 'MAP EMAILS')
  assert.equal(meeting.placeholder, 'Function name')
  assert.equal(checkReply(meeting, 'chess', 'mapEmails()', false), '')
  assert.equal(checkReply(meeting, 'chess', 'map emails'), '')
  assert.equal(checkReply(meeting, 'chess', 'mail merge'), meeting.wrongReply)
  assert.match(html, /data-view="code"/)
  assert.match(html, /each service’s simulated delay/)
  assert.match(html, /simulated Team Lookup delay/)
  assert.doesNotMatch(html, /<th[^>]*>Simulated delay|Name lookup|Buddy lookup/)
  const choices = html.match(/data-setting="users"[^>]*>(.*?)<\/select>/s)[1]
  assert.deepEqual(
    [...choices.matchAll(/<option value="(\d+)">([^<]+)<\/option>/g)].map(
      ([, value, label]) => [Number(value), label],
    ),
    [
      [10, 'Cached'],
      [40, '40 ms'],
      [80, '80 ms'],
      [120, '120 ms'],
      [160, '160 ms'],
    ],
  )
  assert.match(html, /data-play="run"/)
  assert.match(html, /data-view="inbox"/)
  assert.equal(html.match(/data-setting="enabled"/g).length, 3)
  assert.equal(html.match(/data-setting="teams"/g).length, 3)
  assert.equal(html.match(/data-setting="users"/g).length, 3)
  assert.doesNotMatch(html, /contenteditable|memoDraft|NERD MOVES/i)
})

test('Jeff can answer before reproducing INC-241 and gets the first-phase replies', () => {
  const meeting = meetings[1]
  assert.equal(
    meeting.beforeReproduction.solvedReply,
    "Wow, you're quick. Yep that's it.",
  )
  for (const id of day) {
    assert.equal(
      checkReply(meeting, id, 'mail merge', false),
      'Nice guess buddy. Did you even try simulating it?',
    )
    assert.equal(
      checkReply(meeting, id, 'mapEmails', false),
      id === 'chess' ? '' : "I can't tell if that's right...",
    )
  }
})

test('the simulator links to the correct assignments and keeps review comments outside the spec text', () => {
  const html = call(1)
  assert.match(html, /popovertarget="buddy-assignments">See buddy assignments/)
  const chart = html.match(/<aside id="buddy-assignments".*?<\/aside>/s)[0]
  for (const [id, hire, buddy] of [
    [41, 'John', 'Winston'],
    [42, 'Mina', 'Rodwitt'],
    [43, 'Berj', 'Kevin'],
  ]) {
    assert.ok(
      chart.includes(`<td>#${id}</td><td>${hire}</td><td>${buddy}</td>`),
    )
    assert.ok(html.includes(`aria-label="Include ${hire} in test"`))
  }
  const comments = html.match(/<aside id="spec-comments".*?<\/aside>/s)[0]
  assert.match(comments, /popover.*Document comments.*Erika.*Winston/s)
  assert.doesNotMatch(
    html.replace(comments, ''),
    /clear the cache|delivery receipts/,
  )
  for (const i of [0, 1]) {
    assert.ok(
      html.includes(`data-comment="${i}" popovertarget="spec-comments"`),
    )
    assert.ok(comments.includes(`data-passage="${i}"`))
  }
})

const delivered = (run) =>
  run.events
    .filter((event) => event.service === 'relay')
    .map((event) => event.input)
const swapped = { batchSize: 3, teams: [160, 80, 10] }

test('the default two batches deliver all three correct welcome emails', () => {
  const run = simulateNotifications()
  assert.equal(run.batches, 2)
  assert.deepEqual(run.batchNumbers, { 41: 1, 42: 1, 43: 2 })
  assert.equal(run.reproduced, false)
  assert.deepEqual(delivered(run), [
    'John → Winston',
    'Mina → Rodwitt',
    'Berj → Kevin',
  ])
  assert.deepEqual(
    run.events.map((event) => event.at),
    run.events.map((event) => event.at).sort((a, b) => a - b),
  )
  assert.deepEqual(
    run.events
      .filter((event) => event.service === 'scheduler')
      .map((event) => event.input),
    ['#41, #42', '#43'],
  )
  assert.deepEqual(
    simulateNotifications({ window: 500, teams: [-1, '80'], enabled: [0] }),
    run,
  )
})

test('the incident depends on the two reply orders, not a prescribed set of delays', () => {
  const run = simulateNotifications(swapped)
  const forService = (service) =>
    run.events.filter((e) => e.service === service).map((e) => e.input)
  assert.equal(run.batches, 1)
  assert.deepEqual(forService('users'), ['#41', '#42', '#43'])
  assert.deepEqual(forService('teams'), ['#43', '#42', '#41'])
  assert.deepEqual(forService('merge'), ['#41 + #43', '#42 + #42', '#43 + #41'])
  assert.deepEqual(delivered(run), [
    'John → Kevin',
    'Mina → Rodwitt',
    'Berj → Winston',
  ])
  assert.ok(run.reproduced)
  assert.ok(
    simulateNotifications({ batchSize: 3, users: [120, 80, 40] }).reproduced,
  )
  assert.deepEqual(
    simulateNotifications(JSON.parse(JSON.stringify(run.config))),
    run,
  )
  const winston = run.events.find((e) => e.assignment?.buddy === 'Winston')
  assert.match(winston.assignment.note, /chess tables/)
  assert.equal(winston.user.name, 'Berj')
})

test('a different mismatch, separate batches or skipping Mina cannot reproduce the ticket', () => {
  for (const scenario of [
    { ...swapped, batchSize: 2 },
    { ...swapped, batchSize: 1 },
    { ...swapped, enabled: [true, false, true] },
    { ...swapped, teams: [160, 10, 80] },
    { ...swapped, teams: [160, 160, 160] },
    { ...swapped, users: swapped.teams },
    { ...swapped, enabled: [false, false, false] },
  ])
    assert.equal(simulateNotifications(scenario).reproduced, false)
  const isolated = simulateNotifications({ ...swapped, batchSize: 1 })
  assert.equal(isolated.batches, 3)
  assert.deepEqual(isolated.batchNumbers, { 41: 1, 42: 2, 43: 3 })
  assert.deepEqual(
    simulateNotifications({ batchSize: 1, enabled: [false, true, true] })
      .batchNumbers,
    { 42: 1, 43: 2 },
  )
  assert.ok(
    isolated.events
      .filter((e) => e.assignment)
      .every((e) => e.user.id === e.assignment.id),
  )
})

test('simulated delays set reply times and old test runs keep their reply order', () => {
  const run = simulateNotifications(swapped)
  assert.deepEqual(
    run.events.filter((e) => e.service === 'teams').map((e) => [e.input, e.at]),
    [
      ['#43', 10],
      ['#42', 80],
      ['#41', 160],
    ],
  )
  const saved = simulateNotifications({
    window: 100,
    users: [10, 80, 120],
    teams: [160, 80, 10],
  })
  assert.deepEqual(saved, run)
  const presets = simulateNotifications({
    batchSize: 3,
    users: [0, 50, 100],
    teams: [100, 50, 0],
  })
  assert.deepEqual(delivered(presets), delivered(run))
  assert.ok(presets.reproduced)
})

test('completed onboarding calls migrate to the function name', () => {
  for (const chess of ['TEAMMATES', 'NERD MOVES', 'MAIL MERGE']) {
    const progress = { schedule: [...day], meetingLog: { chess } }
    assert.match(board(progress).work, /✓ MAP EMAILS/)
  }
})

test('only assigned meetings can start, and opened or solved meetings can be rejoined', () => {
  const actions = (saved) =>
    [...board(saved).work.matchAll(/class="start-call"[^>]*>([^<]*)</g)].map(
      ([, action]) => action,
    )
  assert.deepEqual(actions({}), Array(7).fill(''))
  assert.deepEqual(actions({ schedule: [...day] }), Array(7).fill('Start'))
  const saved = { schedule: [...day], openedMeetings: [true, false, true] }
  board(saved).assign('lion', null)
  board(saved).assign('chess', null)
  assert.deepEqual(actions(saved), [
    'Rejoin',
    '',
    'Rejoin',
    'Start',
    'Start',
    'Start',
    'Start',
  ])
  assert.deepEqual(actions(solvedMeetings()), Array(7).fill('Rejoin'))
  assert.deepEqual(
    actions({ done: true, openedMeetings: Array(7).fill(false) }),
    Array(7).fill('Rejoin'),
  )
})

test('rejoining alone keeps the shared screen and every message echoes', () => {
  const { work } = board({})
  assert.match(work, /You’re the only one here\./)
  assert.match(work, /id="call-echo" role="status"/)
  for (const [i, meeting] of meetings.entries()) {
    const html = renderCall(meeting, null)
    assert.deepEqual(html.match(/<figcaption>.*?<\/figcaption>/g), [
      '<figcaption>Jeff (You)</figcaption>',
    ])
    assert.equal(html.includes('class="shared-screen"'), i !== 0 && i !== 4)
    assert.doesNotMatch(html, /live-captions|You’re viewing/)
    if (html.includes('chat-sender'))
      assert.match(html, /class="call-chat"[^>]+ hidden>/)
    for (const reply of [meeting.answer, 'hello', 'foul aroma']) {
      assert.equal(checkReply(meeting, null, reply), 'Your message echoes...')
    }
  }
})

test('removing and replacing guests preserves each meeting’s saved work', () => {
  const work = {
    erikaFollowupSeen: true,
    memoCuts: [0, null],
    drafts: { accessLines: '12', oink: 'RO' },
    doorMoves: '1258',
    rehearsal: ['7', '18'],
    starMoves: 'dr',
  }
  const saved = { schedule: [...day], ...structuredClone(work) }
  const { assign } = board(saved)
  for (const id of day) assert.equal(assign(id, null), true)
  const restored = JSON.parse(JSON.stringify(saved))
  const resumed = board(restored)
  assert.equal(resumed.work.match(/>Rejoin<\/button>/g).length, 7)
  for (const i of meetings.keys()) {
    assert.equal(resumed.assign(day[(i + 1) % day.length], i), true)
  }
  assert.deepEqual(restored, {
    ...work,
    openedMeetings: Array(7).fill(true),
    schedule: [...day.slice(1), day[0]],
    meetingLog: {},
  })
})

test('Jetski asks Jeff to review tool access when a guest joins', () => {
  const empty = board({}).work
  assert.equal(empty.match(/class="start-call"[^>]*dialog" hidden>/g).length, 7)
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

test('each meeting distinguishes a wrong answer, a wrong guest and a successful reply', () => {
  const replies = {
    lion: ['No... tha... not it', 'Huh... whe...that?', 'Yes! Tha... it!'],
    chess: [
      "That doesn't seem right.",
      "I couldn't tell you if that's right.",
      'Nice work Jeff.',
    ],
    lightning: ["That doesn't make sense.", "I don't understand.", 'Great.'],
    rainbow: [
      "Hmm.. I wouldn't say that.",
      "I can't tell if that's right...",
      "I'll give you your privacy.",
    ],
    oink: ['Uh huh.', 'Why should I care?', 'Oink oink'],
    grin: [
      "That doesn't sound right.",
      "You sure you aren't scamming me?",
      'Thanks so much Jeff. Hope we get to play together again sometime!',
    ],
    lollipop: ['Umm...', 'Umm...', "Yeah that's right."],
  }
  for (const meeting of meetings) {
    const [wrong, mismatch, success] = replies[meeting.guest]
    assert.equal(meeting.solvedReply, success)
    assert.equal(Boolean(meeting.leaveOnSolve), meeting.guest === 'rainbow')
    for (const id of day) {
      assert.equal(checkReply(meeting, id, 'no'), wrong)
      assert.equal(
        checkReply(meeting, id, meeting.answer.toLowerCase()),
        id === meeting.guest ? '' : mismatch,
      )
    }
  }
})

test('the ledger and logic sheet must be solved before either answer is graded', () => {
  for (const [meeting, early] of [
    [meetings[5], "What does that have to do with settling Jon's balance?"],
    [meetings[6], 'Come on, just give it a try'],
  ]) {
    for (const reply of ['no', meeting.answer]) {
      for (const id of day)
        assert.equal(checkReply(meeting, id, reply, false), early)
      assert.equal(
        checkReply(meeting, null, reply, false),
        'Your message echoes...',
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
  assert.match(html, /You’re sharing your screen/)
  assert.match(renderCall(meetings[3], null), /You’re sharing your screen/)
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

test('Crossroads starts with a populated sheet, a help popup and the invitation in chat', () => {
  const [sheet, chat] = call(6).split('<section class="call-chat"')
  assert.match(sheet, /class="unlocked" hidden/)
  assert.equal(
    sheet.match(/<g class="mirror"><rect [^>]+><text>\/<\/text><\/g>/g).length,
    2,
  )
  assert.equal(sheet.match(/>#<\/text>/g).length, 2)
  assert.match(sheet, /<text>\*<\/text>/)
  assert.match(sheet, /asterisk block at I2/)
  assert.match(sheet, /Project Crossroads/)
  assert.match(chat, /Guest.*Wanna play a game\?/s)
  assert.match(sheet, /popovertarget="move-help"/)
  assert.match(
    sheet,
    /id="move-help" popover>Use the arrow keys or swipe to move your cursor\./,
  )
  assert.match(sheet, /aria-label="Undo"[^>]*><svg/)
  assert.match(sheet, /aria-label="Reset"[^>]*><svg/)
  assert.doesNotMatch(
    sheet,
    /Wanna play|>Undo<|>Reset<|species|brim|lollipop|bird|beam-letters/i,
  )
  for (const answer of [meetings[6].answer, ...meetings[6].previousAnswers])
    assert.ok(!sheet.toUpperCase().includes(answer))
})

test('the beam opens I2 and Jeff has to walk onto it to read the formula', () => {
  const approach = [...'rrrrruuu'].reduce(step, roomStart)
  assert.equal(approach.player, 16)
  assert.equal(step(approach, 'r'), approach)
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
  for (const open of [room, alternate]) {
    assert.ok(open.broken)
    assert.equal(open.visited, false)
    const atStar = [...'r'.repeat(17 - open.player)].reduce(step, open)
    assert.equal(atStar.player, 17)
    assert.ok(atStar.visited)
    const away = step(atStar, 'l')
    assert.equal(away.player, 16)
    assert.ok(away.visited)
    assert.deepEqual(step(away, 'r'), atStar)
  }
  const diverted = step(alternate, 'l')
  assert.notEqual(beam(diverted).at(-1), 17)
  assert.ok(diverted.broken)
  assert.ok([...'rrr'].reduce(step, diverted).visited)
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
  assert.deepEqual(Object.fromEntries(entries), {
    B3: 'FEEDBACK',
    B5: 'HANGOUT',
    G5: 'CHOPPY',
  })
  const [, base, start, count, suffix, n, prefix, delimiter, search] =
    formula.match(
      /^=REPLACE\((\w+),(\d+),(\d+),RIGHT\((\w+),(\d+)\)&" "&LEFT\((\w+),FIND\("(.)",(\w+)\)-1\)\)$/,
    )
  const position = entries.get(search).indexOf(delimiter)
  assert.ok(position > 0)
  const insert =
    entries.get(suffix).slice(-Number(n)) +
    ' ' +
    entries.get(prefix).slice(0, position)
  const result = [...entries.get(base)]
    .toSpliced(Number(start) - 1, Number(count), insert)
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

test('Andrew’s Zoom call starts with two friends, an empty chat and no answer hint', () => {
  const html = call(4)
  assert.equal(meetings[4].platform, 'zoom')
  assert.equal(meetings[4].clue, undefined)
  assert.equal(html.match(/<figure/g).length, 2)
  assert.match(html, /<figcaption>Andrew<\/figcaption>/)
  assert.match(html, /<figcaption>Jeff \(You\)<\/figcaption>/)
  assert.doesNotMatch(html, /shared-screen|presenting|live-captions|<p>|roar/i)
  assert.match(
    html,
    /chat-sender.*Andrew\s*<\/div>\s*<p class="chat-reply" role="status"><\/p>/s,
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
  assert.deepEqual(reloaded, {
    ...saved,
    openedMeetings: [true, false, false, false, false, true, false],
  })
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

test('only a successful logout saves the password and repeat logouts keep it', (t) => {
  const progress = solvedMeetings()
  const answer = memories[5].answer
  const changed = t.mock.fn()
  const puzzle = nineToFive({ progress, answer, changed })
  delete progress.meetingLog.lion
  assert.equal(puzzle.logOut(answer), false)
  progress.meetingLog.lion = meetings[0].answer
  assert.equal(puzzle.logOut('wrong'), false)
  assert.equal(progress.done, undefined)
  assert.equal(progress.guess, undefined)
  assert.equal(changed.mock.callCount(), 0)

  const password = answer.toLowerCase()
  assert.ok(puzzle.logOut(password))
  assert.equal(progress.done, true)
  assert.equal(progress.guess, password)
  assert.equal(changed.mock.callCount(), 1)

  const saved = structuredClone(progress)
  const revisit = nineToFive({ progress: saved, answer, changed })
  assert.equal(revisit.logOut('wrong'), false)
  assert.ok(revisit.logOut(answer))
  assert.equal(saved.guess, password)
  assert.equal(changed.mock.callCount(), 1)
})
