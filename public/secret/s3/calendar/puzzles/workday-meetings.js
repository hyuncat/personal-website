import { escapeText } from '../ui.js'
import { captionHistory } from './workday-captions.js'
import { door, workspace } from './workday-games.js'
import { ledger } from './workday-ledger.js'
import { welcomeDoc } from './workday-memo.js'
import { codeReview } from './workday-review.js'

// A meeting supplies the task. The player supplies the picture, including
// when the guest is wrong. None of these renderers substitutes the right one.
export const meetings = [
  {
    time: '9 AM',
    guest: 'lion',
    title: 'Check-in with Erika',
    detail: 'Next quarter’s team offsite',
    clue: "Sorry, my ... utting out. Did you catch where we're.. goi.... team offsi..?",
    answer: 'PRIDE ROCK',
    previousAnswers: ['LIONESSES'],
  },
  {
    time: '10 AM',
    guest: 'chess',
    title: 'Project onboarding with Winston',
    detail: 'One last pass on the welcome doc',
    answer: 'NERD MOVES',
    previousAnswers: ['TEAMMATES'],
  },
  {
    time: '11 AM',
    guest: 'lightning',
    title: '1-on-1 code review',
    detail: 'A bug in your first CL',
    clue: 'Hey Jeff, read_file and run_command shouldn’t have access to each other, even indirectly. Can you flag the lines that let this through?',
    followUp:
      "Whew, that fix sent some sparks flying. What could've caused this bug?",
    answer: 'COPY PASTE',
    placeholder: 'Your reply',
  },
  {
    time: '1 PM',
    guest: 'rainbow',
    title: 'Private sync',
    detail: 'Do not disturb',
    muted: true,
    clue: 'Can you unlock the door to the meeting room? The keys got all shuffled.',
    followUp: 'Something smells off here... what is it?',
    answer: 'FOWL AROMA',
    previousAnswers: ['BIOHAZARD'],
    wrongReply: "Hmm.. I wouldn't say that.",
    match: 'The colors on the lock match the stripes above your guest’s nose.',
  },
  {
    time: '2 PM',
    guest: 'oink',
    title: 'Sync with Andrew',
    detail: 'https://urldefense.com/v3/__https://zoom.us/j/…',
    platform: 'zoom',
    placeholder: '',
    answer: 'ROAR',
    // The short Zoom reply becomes a full clue on the solved appointment.
    solvedText: 'ROAR TO PIG',
  },
  {
    time: '3 PM',
    guest: 'grin',
    title: 'Rehearsal logistics',
    detail: 'Settle Venmo discrepancies',
    clue: "Jon kept telling me he wanted to “see energy” from me. I couldn't see why that kept him from settling his balance. Can you help settle our accounts?",
    earlyReply: "What does that have to do with settling Jon's balance?",
    followUp: 'I see now. So what do you owe me?',
    answer: 'SAY CHEESE',
  },
  {
    time: '4 PM',
    guest: 'lollipop',
    title: 'Logic systems review',
    detail: 'Merge rules across four worlds',
    answer: 'HAPPY FEET',
    previousAnswers: [
      'CANDY SHOP',
      'RELAY RACE',
      'BRAWLNEMIES',
      'MELEE RIVALS',
      'FRENEMIES',
    ],
  },
]

const tasks = {
  chess: welcomeDoc,
  lightning: codeReview,
  rainbow: door,
  grin: ledger,
  lollipop: workspace,
}

const documents = {
  lollipop: ['Project Crossroads', '#188038', 'M5 8h10v9H5ZM5 12h10m-5-4v9'],
  chess: ['Your first design review', '#1a73e8', 'M6 8h8M6 12h8M6 16h5'],
  lightning: [
    'tool_access.cc · CL #1 · Jeff',
    '#5f6368',
    'm8 9-3 3 3 3m4-6 3 3-3 3',
  ],
  grin: ['Rehearsal expenses (USD)', '#188038', 'M5 8h10v9H5ZM5 12h10m-5-4v9'],
}

function shareTitle(guest) {
  if (!documents[guest]) return ''
  const [title, color, icon] = documents[guest]
  return `<div class="share-title">
    <svg width="19" height="23" viewBox="0 0 20 24" aria-hidden="true">
      <path d="M1 4q0-3 3-3h9l6 6v14q0 2-2 2H4q-3 0-3-3Z" fill="${color}"/>
      <path d="M13 1v6h6Z" fill="#fff" opacity=".4"/>
      <path d="${icon}" fill="none" stroke="white" stroke-width="1.5" stroke-linecap="round"/>
    </svg>
    ${title}
  </div>`
}

export function renderCall(meeting, src, alt) {
  const gallery = (feeds) => `<div class="call-gallery">
    ${feeds}
    <figure class="call-video self-view">
      <img src="/secret/s3/calendar/art/workday/jeff.png" alt="Jeff’s lion profile" draggable="false">
      <span aria-hidden="true">J</span>
      <figcaption>Jeff (You)</figcaption>
    </figure>
  </div>`
  if (!src)
    return `${gallery('')}
      <section class="call-chat waiting" aria-label="In-call messages">
        <p>You’re the only one here.</p>
        <p class="chat-reply" role="status"></p>
      </section>`

  const feed = (name) => `<figure class="call-video">
    <img src="${src}" alt="${escapeText(alt)}" draggable="false">
    <figcaption>${name}${meeting.muted ? '<span class="muted"> · Muted</span>' : ''}</figcaption>
  </figure>`
  const guest =
    { chess: 'Winston', lightning: 'Jetski', oink: 'Andrew', grin: 'Rod' }[
      meeting.guest
    ] ?? 'Guest'
  const captions = meeting.guest === 'lion'
  if (captions)
    return (
      gallery(feed('Erika · Laptop') + feed('Erika · Phone')) +
      captionHistory(meeting.clue)
    )
  const videos = gallery(feed(guest))
  if (!tasks[meeting.guest]) return videos

  const chat = meeting.clue
    ? `<section class="call-chat" aria-label="In-call messages">
        <div class="chat-sender">
          <svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" stroke-linejoin="round" fill="none" aria-hidden="true">
            <path d="M21 4H3v17l4-4h14zM7 9h10M7 13h7"/>
          </svg>
          ${guest}
        </div>
        <p>${escapeText(meeting.clue)}</p>
        <p class="chat-followup" aria-live="polite"></p>
        ${meeting.wrongReply ? '<p class="chat-reply" role="status"></p>' : ''}
      </section>`
    : ''

  return `${videos}
  <div class="shared-screen">
    <div>
      <div class="presenting">
        <svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" aria-hidden="true">
          <rect x="2" y="4" width="20" height="14" rx="2"/>
          <path d="M12 15V7m-4 4 4-4 4 4M8 21h8"/>
        </svg>
        You’re viewing ${guest === 'Guest' ? 'your guest' : guest}’s screen
      </div>
      ${shareTitle(meeting.guest)}
    </div>
    ${tasks[meeting.guest]()}
  </div>
  ${chat}`
}
