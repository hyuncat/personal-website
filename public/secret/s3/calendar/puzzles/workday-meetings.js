import { escapeText } from '../ui.js'
import { captionHistory } from './workday-captions.js'
import { door, workspace } from './workday-games.js'
import { ledger } from './workday-ledger.js'
import { notificationDoc } from './workday-notifications.js'
import { codeReview } from './workday-review.js'

// A meeting supplies the task. The player supplies the picture, including
// when the guest is wrong. None of these renderers substitutes the right one.
export const meetings = [
  {
    time: '9 AM',
    guest: 'lion',
    title: 'Check-in with Erika',
    detail: 'Next quarter’s team offsite',
    hasWork: (progress) => progress.erikaFollowupSeen,
    clue: "Sorry, my ... utting out. Did you catch where we're.. goi.... team offsi..?",
    answer: 'PRIDE ROCK',
    previousAnswers: ['LIONESSES'],
    wrongReply: 'No... tha... not it',
    wrongGuestReply: 'Huh... whe...that?',
    solvedReply: 'Yes! Tha... it!',
  },
  {
    time: '10 AM',
    guest: 'chess',
    title: 'Project onboarding with Winston',
    detail: 'Deep dive into last quarter’s notification bug',
    hasWork: (progress) =>
      progress.notifications ||
      progress.memoDraft ||
      progress.memoCuts?.some(Number.isInteger),
    clue: 'Last quarter, our onboarding system would sometimes send new hires welcome emails from the wrong buddy. Can you find out what caused the bug?',
    followUp: 'Yeah, that was it. Which function caused the issue?',
    answer: 'MAP EMAILS',
    placeholder: 'Function name',
    beforeReproduction: {
      wrongReply: 'Nice guess buddy. Did you even try simulating it?',
      wrongGuestReply: "I can't tell if that's right...",
      solvedReply: "Wow, you're quick. Yep that's it.",
    },
    wrongReply: "That doesn't seem right.",
    wrongGuestReply: "I couldn't tell you if that's right.",
    solvedReply: 'Nice work Jeff.',
    previousAnswers: ['TEAMMATES', 'NERD MOVES', 'MAIL MERGE'],
  },
  {
    time: '11 AM',
    guest: 'lightning',
    title: '1-on-1 code review',
    detail: 'A bug in your first CL',
    hasWork: (progress) =>
      progress.reviewedLines || progress.drafts?.accessLines,
    clue: 'Hey Jeff, read_file and run_command shouldn’t have access to each other, even indirectly. Can you flag the lines that let this through?',
    followUp:
      "Whew, that fix sent some sparks flying. What could've caused this bug?",
    answer: 'COPY PASTE',
    placeholder: 'Your reply',
    wrongReply: "That doesn't make sense.",
    wrongGuestReply: "I don't understand.",
    solvedReply: 'Great.',
  },
  {
    time: '1 PM',
    guest: 'rainbow',
    title: 'Private sync',
    detail: 'Do not disturb',
    selfShare: true,
    hasWork: (progress) => progress.doorMoves || progress.keypadPreview,
    muted: true,
    clue: 'Can you unlock the door to the meeting room? The keys got all shuffled.',
    followUp: 'Something smells off here... what is it?',
    answer: 'FOWL AROMA',
    previousAnswers: ['BIOHAZARD'],
    wrongReply: "Hmm.. I wouldn't say that.",
    wrongGuestReply: "I can't tell if that's right...",
    solvedReply: "I'll give you your privacy.",
    leaveOnSolve: true,
  },
  {
    time: '2 PM',
    guest: 'oink',
    title: 'Sync with Andrew',
    detail: 'https://urldefense.com/v3/__https://zoom.us/j/…',
    platform: 'zoom',
    placeholder: '',
    answer: 'ROAR',
    wrongReply: 'Uh huh.',
    wrongGuestReply: 'Why should I care?',
    solvedReply: 'Oink oink',
    // The short Zoom reply becomes a full clue on the solved appointment.
    solvedText: 'ROAR TO PIG',
  },
  {
    time: '3 PM',
    guest: 'grin',
    title: 'Rehearsal logistics',
    detail: 'Settle Venmo discrepancies',
    hasWork: (progress) => progress.rehearsal?.some(Boolean),
    clue: "Jon kept telling me he wanted to “see energy” from me. I couldn't see why that kept him from settling his balance. Can you help settle our accounts?",
    earlyReply: "What does that have to do with settling Jon's balance?",
    followUp: 'I see now. So what do you owe me?',
    answer: 'SAY CHEESE',
    wrongReply: "That doesn't sound right.",
    wrongGuestReply: "You sure you aren't scamming me?",
    solvedReply:
      'Thanks so much Jeff. Hope we get to play together again sometime!',
  },
  {
    time: '4 PM',
    guest: 'lollipop',
    title: 'Logic systems review',
    detail: 'Merge rules across four worlds',
    hasWork: (progress) => progress.starMoves,
    clue: 'Wanna play a game?',
    answer: 'HAPPY FEET',
    earlyReply: 'Come on, just give it a try',
    wrongReply: 'Umm...',
    wrongGuestReply: 'Umm...',
    solvedReply: "Yeah that's right.",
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
  chess: notificationDoc,
  lightning: codeReview,
  rainbow: door,
  grin: ledger,
  lollipop: workspace,
}

const documents = {
  lollipop: ['Project Crossroads', '#188038', 'M5 8h10v9H5ZM5 12h10m-5-4v9'],
  chess: [
    'Employee notifications · Design doc',
    '#1a73e8',
    'M6 8h8M6 12h8M6 16h5',
  ],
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

function guestName(meeting) {
  return (
    { chess: 'Winston', lightning: 'Jetski', oink: 'Andrew', grin: 'Rod' }[
      meeting.guest
    ] ?? 'Guest'
  )
}

export function shareLabel(meeting, present) {
  if (meeting.selfShare) return 'You’re sharing your screen'
  if (!present) return 'Shared screen'
  const guest = guestName(meeting)
  return `You’re viewing ${guest === 'Guest' ? 'your guest' : guest}’s screen`
}

export function renderGallery(meeting, src, alt) {
  const feed = (name) => `<figure class="call-video">
    <img src="${src}" alt="${escapeText(alt)}" draggable="false">
    <figcaption>${name}${meeting.muted ? '<span class="muted"> · Muted</span>' : ''}</figcaption>
  </figure>`
  const feeds = !src
    ? ''
    : meeting.guest === 'lion'
      ? feed('Erika · Laptop') + feed('Erika · Phone')
      : feed(guestName(meeting))
  return `<div class="call-gallery">
    ${feeds}
    <figure class="call-video self-view">
      <img src="/secret/s3/calendar/art/workday/jeff.png" alt="Jeff’s lion profile" draggable="false">
      <span aria-hidden="true">J</span>
      <figcaption>Jeff (You)</figcaption>
    </figure>
  </div>`
}

export function renderCall(meeting, src, alt) {
  const videos = renderGallery(meeting, src, alt)
  if (meeting.guest === 'lion')
    return src ? videos + captionHistory(meeting.clue) : videos

  const prompt = meeting.clue
    ? `<p>${escapeText(meeting.clue)}</p>
        <p class="chat-followup" aria-live="polite"></p>`
    : ''
  const chat =
    prompt || meeting.solvedReply
      ? `<section class="call-chat" aria-label="In-call messages"${src ? '' : ' hidden'}>
        <div class="chat-sender">
          <svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" stroke-linejoin="round" fill="none" aria-hidden="true">
            <path d="M21 4H3v17l4-4h14zM7 9h10M7 13h7"/>
          </svg>
          ${guestName(meeting)}
        </div>
        ${prompt}
        <p class="chat-reply" role="status"></p>
      </section>`
      : ''
  if (!tasks[meeting.guest]) return videos + chat

  return `${videos}
  <div class="shared-screen">
    <div>
      <div class="presenting">
        <svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" aria-hidden="true">
          <rect x="2" y="4" width="20" height="14" rx="2"/>
          <path d="M12 15V7m-4 4 4-4 4 4M8 21h8"/>
        </svg>
        <span>${shareLabel(meeting, src)}</span>
      </div>
      ${shareTitle(meeting.guest)}
    </div>
    ${tasks[meeting.guest]()}
  </div>
  ${chat}`
}
