import { $, clean, escapeText } from '../ui.js'
import {
  meetings,
  renderCall,
  renderGallery,
  shareLabel,
} from './workday-meetings.js'
import { connectLedger } from './workday-ledger.js'
import { connectCaptions } from './workday-captions.js'
import { connectGame } from './workday-games.js'
import { connectNotifications } from './workday-notifications.js'
import { connectReview } from './workday-review.js'

const guests = {
  lightning: 'Cat with lightning forking up from both raised paws',
  oink: 'Pink pig with a heart above the caption Oink',
  lollipop: 'Bird holding a spiral lollipop, cap brim pointing right',
  lion: 'Lioness resting her paws on a green ledge',
  grin: 'Grinning black and white cat with bright green eyes',
  chess:
    'Man with glasses and a mustache, wearing a buttoned shirt with a collar. Chess pawns on a table, red smoke behind him.',
  rainbow:
    'Dog with a huge nose. Above it, bands of blue, cyan, yellow and red.',
}
const contacts = Object.keys(guests)
const src = (id) => `/secret/s3/calendar/art/workday/${id}.png`

// Restore a finished day without supplying the final answer.
export function solvedMeetings() {
  return {
    schedule: meetings.map(({ guest }) => guest),
    meetingLog: Object.fromEntries(
      meetings.map(({ guest, answer }) => [guest, answer]),
    ),
  }
}

// The old photo tray had 14 slots and different images.
function restore(schedule) {
  if (Array.isArray(schedule) && schedule.length === meetings.length) {
    const ids = schedule.filter((id) => id !== null)
    if (
      ids.every((id) => contacts.includes(id)) &&
      new Set(ids).size === ids.length
    )
      return schedule
  }
  return Array(meetings.length).fill(null)
}

function repliesFor(meeting, ready) {
  return !ready && meeting.beforeReproduction
    ? meeting.beforeReproduction
    : meeting
}

export function checkReply(meeting, id, reply, ready = true) {
  if (!id) return 'Your message echoes...'
  if (!ready && meeting.earlyReply) return meeting.earlyReply
  const replies = repliesFor(meeting, ready)
  if (clean(reply) !== clean(meeting.answer))
    return replies.wrongReply ?? 'That doesn’t fit. Check your answer.'
  if (id !== meeting.guest)
    return replies.wrongGuestReply ?? "What? That's out of my scope."
  return ''
}

function meetingContents(i, id, solved) {
  const { time, title, detail, answer, solvedText = answer } = meetings[i]
  const detailClass = detail.startsWith('https://')
    ? 'day-detail day-url'
    : 'day-detail'
  return `<span class="sr-only">${time}</span>
    <span class="avatar">${id ? `<img src="${src(id)}" alt="${escapeText(guests[id])}" draggable="false">` : ''}</span>
    <span>
      <span class="day-title">${escapeText(title)}</span>
      <span class="${detailClass}">${escapeText(detail)}</span>
      ${solved ? `<span class="day-guest">✓ ${escapeText(solvedText)}</span>` : ''}
      ${id ? '' : '<span class="sr-only">Add guest</span>'}
    </span>`
}

export default function nineToFive({ progress, changed, answer, onLogout }) {
  if (progress.done) Object.assign(progress, solvedMeetings())
  const schedule = (progress.schedule = restore(progress.schedule))
  const log = (progress.meetingLog ??= {})
  const drafts = (progress.drafts ??= {})
  meetings.forEach(({ guest, answer, previousAnswers }, i) => {
    if (previousAnswers?.includes(log[guest])) log[guest] = answer
    // Older saves allowed a guest to move after a successful call. Keep the
    // reply, but require a new Send instead of grading a later photo swap.
    if (log[guest] === answer && schedule[i] !== guest) {
      drafts[guest] ??= answer
      delete log[guest]
    }
  })
  const solved = (i) => {
    const { guest, answer } = meetings[i]
    return schedule[i] === guest && log[guest] === answer
  }
  // Older calendars only recorded actions inside the call. Opening a meeting
  // now counts even if Jeff leaves immediately or moves the guest elsewhere.
  const opened = (progress.openedMeetings ??= meetings.map((meeting, i) =>
    Boolean(solved(i) || drafts[meeting.guest] || meeting.hasWork?.(progress)),
  ))
  function callAction(i) {
    if (opened[i] || solved(i)) return 'Rejoin'
    return schedule[i] ? 'Start' : ''
  }
  const verify = () => meetings.every((_, i) => solved(i))
  const locked = (id) => {
    const from = schedule.indexOf(id)
    return from !== -1 && solved(from)
  }

  function logOut(guess) {
    if (!verify() || clean(guess) !== clean(answer)) return false
    if (!progress.done) {
      progress.guess = guess
      progress.done = true
      changed()
    }
    return true
  }

  // Moving an invitation can change two slots. Neither may be locked.
  function assign(id, to) {
    if (progress.done || locked(id) || (to !== null && solved(to))) return false
    const from = schedule.indexOf(id)
    if (from !== -1) schedule[from] = to === null ? null : schedule[to]
    if (to !== null) schedule[to] = id
    return true
  }
  const appointments = meetings.map(({ time, title }, i) => {
    const action = callAction(i)
    return `<div class="day-hour">
      <span class="day-time">${time}</span>
      <div class="appointment-wrap" data-drop="${i}">
        <button type="button" class="appointment" data-event="${i}" data-guest="${schedule[i] ?? ''}" ${solved(i) ? 'disabled' : ''}>
          ${meetingContents(i, schedule[i], solved(i))}
        </button>
        <button type="button" class="start-call" aria-label="${action} ${escapeText(title)}" aria-haspopup="dialog"${action ? '' : ' hidden'}>${action}</button>
      </div>
    </div>`
  })
  appointments.splice(
    3,
    0,
    `<div class="day-hour">
      <span class="day-time">12 PM</span><div class="lunch">Lunch</div>
    </div>`,
  )

  const portraits = contacts
    .map(
      (id) => `
      <button type="button" class="contact" data-guest="${id}" ${locked(id) ? 'disabled' : ''}>
        <img class="avatar" src="${src(id)}" alt="${escapeText(guests[id])}" draggable="false">
        <span class="contact-info"></span>
      </button>`,
    )
    .join('')

  const work = `<div id="workday">
    <aside class="photo-tray" aria-label="Guests">
      <h2>Guests</h2>
      <div class="photo-grid">
        ${portraits}
        <button type="button" id="enlarge-photos" aria-label="View guest profiles" title="View guest profiles" aria-haspopup="dialog">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <circle cx="10" cy="10" r="7"/><path d="M15 15l6 6M7 10h6M10 7v6"/>
          </svg>
        </button>
      </div>
      <div class="day-tip" id="day-tip" role="status">Drag a guest to a meeting.</div>
      <button type="button" id="workday-logout" aria-haspopup="dialog" hidden>Log out</button>
    </aside>
    <section class="day-view" aria-label="Friday meetings">
      <h2><span>25</span> Friday <small id="meeting-count">Meetings</small></h2>
      ${appointments.join('')}
      <div class="day-end"><span class="day-time">5 PM</span></div>
    </section>
    <dialog id="logout-dialog" aria-labelledby="logout-title" aria-describedby="logout-prompt">
      <form id="logout-form" autocomplete="off">
        <div class="logout-bar">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="9"/>
            <path d="M12 6v6l2.5 4.33"/>
          </svg>
          <time datetime="17:00">5:00 PM</time>
          <button type="button" id="logout-close" aria-label="Back to meetings" title="Back to meetings">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg>
          </button>
        </div>
        <div class="logout-body">
          <h3 id="logout-title">Time to log out</h3>
          <p id="logout-prompt">How were your meetings today?</p>
          <div class="logout-row">
            <div class="logout-field">
              <label for="workday-password">Password</label>
              <input id="workday-password" type="password" autocomplete="off" spellcheck="false" autocapitalize="none" aria-describedby="logout-error" autofocus>
              <button type="button" id="toggle-password" aria-label="Show password" aria-pressed="false">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M2 12Q5.5 5 12 5t10 7q-3.5 7-10 7T2 12Z"/>
                  <circle cx="12" cy="12" r="3"/>
                  <path class="slash" d="m3 3 18 18"/>
                </svg>
              </button>
            </div>
            <button type="submit" aria-label="Log out">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>
            </button>
          </div>
          <p id="logout-error" role="alert"></p>
        </div>
      </form>
    </dialog>
    <dialog id="photo-viewer" aria-labelledby="guest-title" aria-describedby="guest-detail">
      <div class="guest-heading">
        <button type="button" id="guest-back" aria-label="Back to guests" hidden>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7"/></svg>
        </button>
        <div>
          <h3 id="guest-title">Guest photo</h3>
          <div id="guest-detail" aria-live="polite"></div>
        </div>
        <button type="button" id="guest-close" aria-label="Close">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6"/></svg>
        </button>
      </div>
      <div id="guest-picker" class="photo-grid">${portraits}
        <button type="button" id="guest-remove" hidden>Remove guest</button>
      </div>
      <div id="guest-profile" hidden>
        <div class="guest-picture" aria-live="polite"><img alt="" draggable="false"></div>
        <div class="guest-actions">
          <button type="button" id="guest-prev" aria-label="Previous guest">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>
          </button>
          <button type="button" id="guest-next" aria-label="Next guest">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>
          </button>
          <button type="button" id="guest-confirm">Confirm guest</button>
        </div>
      </div>
    </dialog>
    <dialog id="meeting" aria-labelledby="call-title">
      <form id="call-form">
        <div class="call-header">
          <span class="zoom-logo">zoom</span>
          <svg width="24" height="21" viewBox="0 0 24 21" aria-hidden="true">
            <rect x="1" y="3" width="16" height="15" rx="4" fill="#4285f4"/>
            <path d="M1 8V7q0-4 4-4h7v5Z" fill="#fbbc04"/>
            <path d="M1 12h5v6H5q-4 0-4-4Z" fill="#ea4335"/>
            <path d="M12 3h1q4 0 4 4v1l6-4v13l-6-4v1q0 4-4 4h-1Z" fill="#34a853"/>
          </svg>
          <span class="call-time"></span>
          <h3 id="call-title" tabindex="-1" autofocus></h3>
          <button type="button" id="call-guest" aria-haspopup="dialog">Add guest</button>
          <time id="call-duration">00:00</time>
        </div>
        <div id="call-task"></div>
        <section class="call-chat waiting" id="call-waiting" aria-label="In-call messages" hidden>
          <p>You’re the only one here.</p>
          <p class="chat-reply" id="call-echo" role="status"></p>
        </section>
        <div class="call-controls">
          <input id="call-answer" aria-label="Meeting answer" autocomplete="off" spellcheck="false" autocapitalize="characters" required maxlength="40">
          <button type="submit" id="call-send">Send
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true">
              <path d="M3 3 22 12 3 21l3-9Z M6 12h16"/>
            </svg>
          </button>
        </div>
        <div class="msg" role="status" id="call-feedback"></div>
        <div class="call-toolbar">
          <button id="call-mic" type="button" aria-pressed="true" title="Toggle simulated microphone">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="9" y="2" width="6" height="12" rx="3"/>
              <path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v4m-4 0h8"/>
              <path class="off" d="M2 2l20 20"/>
            </svg>
            <span>Mute</span>
          </button>
          <button id="call-camera" type="button" aria-pressed="true" title="Toggle Jeff’s video">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="2" y="5" width="14" height="14" rx="2"/>
              <path d="M16 10l6-4v12l-6-4Z"/>
              <path class="off" d="M2 2l20 20"/>
            </svg>
            <span>Stop video</span>
          </button>
          <button id="call-view" type="button" aria-pressed="false" title="Toggle gallery view">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>
            </svg>
            <span>Gallery</span>
          </button>
          <button type="button" id="leave-call">
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="currentColor" stroke="none" d="M1 13Q12 2 23 13v2l-3 3-4-3v-3q-4-2-8 0v3l-4 3-3-3Z"/>
            </svg>
            Leave
          </button>
        </div>
      </form>
    </dialog>
  </div>`

  function setup() {
    const board = $('workday')
    const directory = [...board.querySelectorAll('.contact')]
    const picker = $('guest-picker')
    const entries = [...board.querySelectorAll('.appointment')]
    const starts = [...board.querySelectorAll('.start-call')]
    const call = $('meeting')
    const task = $('call-task')
    const field = $('call-answer')
    const send = $('call-send')
    let feedback = $('call-feedback')
    const tip = $('day-tip')
    const instructions = tip.textContent
    const logout = $('workday-logout')
    const dialog = $('logout-dialog')
    const password = $('workday-password')
    const togglePassword = $('toggle-password')
    const error = $('logout-error')
    let active = null
    let selected = null
    let vacancy = null

    function clearError() {
      password.removeAttribute('aria-invalid')
      error.textContent = ''
    }
    function openLogout() {
      if (!dialog.isConnected || !verify()) return
      clearError()
      password.type = 'password'
      togglePassword.setAttribute('aria-pressed', 'false')
      if (progress.done)
        password.value =
          clean(progress.guess) === clean(answer) ? progress.guess : answer
      dialog.showModal()
      password.select()
    }
    logout.onclick = openLogout
    $('logout-close').onclick = () => dialog.close()
    dialog.onclick = (event) => {
      if (event.target === dialog) dialog.close()
    }
    togglePassword.onclick = () => {
      const show = password.type === 'password'
      password.type = show ? 'text' : 'password'
      togglePassword.setAttribute('aria-pressed', String(show))
    }
    password.value = progress.guess ?? ''
    password.oninput = clearError
    $('logout-form').onsubmit = (event) => {
      event.preventDefault()
      if (!dialog.open) return
      if (!logOut(password.value)) {
        password.setAttribute('aria-invalid', 'true')
        error.textContent = 'Incorrect password'
        password.focus()
        password.select()
        return
      }
      dialog.close()
      onLogout()
    }

    function draw() {
      const count = meetings.filter((_, i) => solved(i)).length
      const finished = count === meetings.length
      $('meeting-count').textContent = `Meetings · ${count}/${meetings.length}`
      board.classList.toggle('meetings-complete', finished)
      tip.hidden = finished
      logout.hidden = !finished
      directory.forEach((button) => {
        const id = button.dataset.guest
        const alt = guests[id]
        const index = schedule.indexOf(id)
        const time = meetings[index]?.time
        const inPicker = picker.contains(button)
        const answered = locked(id)
        button.disabled = answered && (inPicker || !finished)
        const isCurrent = inPicker && index === active
        if (inPicker) button.setAttribute('aria-current', String(isCurrent))
        else if (finished) button.removeAttribute('aria-pressed')
        else button.setAttribute('aria-pressed', String(id === selected))
        button.setAttribute(
          'aria-label',
          time ? `${alt}, scheduled at ${time}` : alt,
        )
        button.classList.toggle('scheduled', Boolean(time))
        button.querySelector('.contact-info').textContent = isCurrent
          ? 'Current'
          : time
            ? `${answered ? '✓ ' : ''}${time}`
            : ''
      })
      entries.forEach((button, i) => {
        const id = schedule[i]
        const answered = solved(i)
        if (
          button.dataset.guest !== (id ?? '') ||
          answered !== Boolean(button.querySelector('.day-guest'))
        ) {
          button.dataset.guest = id ?? ''
          button.innerHTML = meetingContents(i, id, answered)
        }
        button.disabled = answered
        const action = callAction(i)
        starts[i].hidden = !action
        starts[i].textContent = action
        starts[i].setAttribute('aria-label', `${action} ${meetings[i].title}`)
        button.setAttribute(
          'aria-pressed',
          String(id ? id === selected : vacancy === i),
        )
      })
      tip.textContent =
        vacancy !== null
          ? `Choose a guest for ${meetings[vacancy].time}.`
          : selected
            ? 'Choose a meeting for this guest.'
            : instructions
    }

    function toggle(id, onLabel, offLabel) {
      const button = $(id)
      function set(on) {
        button.setAttribute('aria-pressed', String(on))
        button.querySelector('span').textContent = on ? onLabel : offLabel
      }
      button.onclick = () => set(button.getAttribute('aria-pressed') !== 'true')
      return set
    }
    const setMic = toggle('call-mic', 'Mute', 'Unmute')
    const setCamera = toggle('call-camera', 'Stop video', 'Start video')
    const setGallery = toggle('call-view', 'Shared screen', 'Gallery')
    let review
    let finishNotifications
    let clock
    let ready
    let departure
    call.onclose = () => {
      clearInterval(clock)
      clearTimeout(departure)
    }
    function syncGuest() {
      const id = schedule[active]
      $('call-guest').textContent = id ? 'Change guest' : 'Add guest'
      $('call-waiting').hidden = Boolean(id)
      $('call-feedback').hidden = !id
      $('call-feedback').textContent = ''
      const chat = task.querySelector('.call-chat')
      if (chat) chat.hidden = !id
      feedback = id
        ? (task.querySelector('.chat-reply') ?? $('call-feedback'))
        : $('call-echo')
      feedback.textContent = ''
    }
    function showCompletion(rejoining) {
      const meeting = meetings[active]
      call.classList.add('completed')
      finishNotifications?.()
      $('call-guest').disabled = field.disabled = send.disabled = true
      field.value = `✓ ${meeting.answer}`
      feedback.textContent = repliesFor(meeting, ready).solvedReply ?? ''
      // Keep the call toolbar and scrollable documents usable.
      call.onkeydown = null
      for (const el of task.querySelectorAll(
        'input, select, button:not([data-inspect])',
      ))
        el.disabled = true
      if (!progress.erikaFollowupSeen)
        task.querySelector('.caption-followup')?.remove()

      if (meeting.leaveOnSolve) {
        // The guest leaves the video call, but Jeff keeps sharing until he leaves.
        setGallery(false)
        const guest = task.querySelector('.call-video:not(.self-view)')
        function guestLeft() {
          guest.remove()
          $('call-echo').textContent = ''
          $('call-waiting').hidden = false
        }
        if (rejoining) guestLeft()
        else departure = setTimeout(guestLeft, 1500)
      }
    }
    function showCallContent() {
      const meeting = meetings[active]
      const id = schedule[active]
      const completed = solved(active)
      call.classList.remove('completed')
      task.innerHTML = renderCall(meeting, id && src(id), guests[id])
      ready = true
      $('call-guest').disabled = field.disabled = send.disabled = false
      syncGuest()
      setGallery(false)
      $('call-view').hidden = !call.querySelector('.shared-screen')
      field.value = drafts[meeting.guest] ?? ''
      field.placeholder =
        meeting.placeholder ?? meeting.answer.replace(/[A-Z]/g, '·')
      field.setAttribute('aria-label', 'Meeting answer')
      function showFollowUp(done) {
        if (meeting.followUp) {
          call.querySelector('.chat-followup').textContent = done
            ? meeting.followUp
            : ''
        }
      }
      function setReady(done) {
        ready = done
        feedback.textContent = ''
        if (!meeting.earlyReply) field.disabled = send.disabled = !done
        showFollowUp(done)
      }
      // Jeff can diagnose the bug from the code alone. Reproducing it
      // changes Winston's question without gating the reply.
      finishNotifications = connectNotifications(
        call,
        progress,
        changed,
        (reproduced) => {
          ready = reproduced
          feedback.textContent = ''
          showFollowUp(reproduced)
        },
      )
      connectGame(call, progress, changed, setReady, completed)
      review = connectReview(call, meeting, progress, changed, completed)
      connectLedger(call, progress, changed, setReady, completed)
      if (completed) showCompletion(true)
      else connectCaptions(call, progress, changed)
    }
    function openCall(i) {
      if (!callAction(i)) return
      active = i
      selected = vacancy = null
      if (!opened[i] && !solved(i)) {
        opened[i] = true
        changed()
      }
      draw()
      const meeting = meetings[i]
      call.dataset.platform = meeting.platform ?? 'meet'
      call.querySelector('.call-time').textContent = meeting.time
      $('call-title').textContent = meeting.title
      setMic(!meeting.muted)
      if (meeting.platform === 'zoom') setCamera(true)
      showCallContent()
      call.showModal()
      call.scrollTop = 0
      const joined = Date.now()
      $('call-duration').textContent = '00:00'
      clock = setInterval(() => {
        if (!call.isConnected || !call.open) return clearInterval(clock)
        const seconds = Math.floor((Date.now() - joined) / 1000)
        $('call-duration').textContent = [
          Math.floor(seconds / 60),
          seconds % 60,
        ]
          .map((part) => String(part).padStart(2, '0'))
          .join(':')
      }, 1000)
    }
    starts.forEach((button, i) => {
      button.onclick = () => openCall(i)
    })
    $('leave-call').onclick = () => call.close()
    field.oninput = () => {
      feedback.textContent = ''
      const key = review?.pending ? 'accessLines' : meetings[active].guest
      drafts[key] = field.value
      review?.update()
      changed()
    }
    $('call-form').onsubmit = (event) => {
      event.preventDefault()
      if (send.disabled) return
      const meeting = meetings[active]
      const id = schedule[active]
      if (id && review?.pending) return review.sendLines()
      const { guest, answer } = meeting
      $('call-feedback').textContent = ''
      const response = checkReply(meeting, id, field.value, ready)
      if (response) {
        feedback.textContent = response
        return
      }
      log[guest] = answer
      delete drafts[guest]
      draw()
      changed()
      showCompletion(false)
      // A second Enter after sending mustn't hang up Jeff's screen share.
      if (meeting.leaveOnSolve) $('call-title').focus({ preventScroll: true })
      else $('leave-call').focus()
      if (verify()) call.addEventListener('close', openLogout, { once: true })
    }

    function place(id, to) {
      if (!assign(id, to)) return
      selected = null
      vacancy = null
      draw()
      changed()
    }
    draw()
    if (!progress.done && verify()) openLogout()
    bindPhotos(board, place)
    for (const button of directory) {
      const id = button.dataset.guest
      if (picker.contains(button)) button.onclick = () => preview(id)
      else {
        button.setAttribute('aria-haspopup', 'dialog')
        button.onclick = () => zoom(id)
      }
    }
    entries.forEach((button, i) => {
      button.onclick = (e) => {
        if (
          schedule[i] &&
          !selected &&
          vacancy === null &&
          e.target.closest('.avatar')
        )
          return zoom(schedule[i])
        if (selected)
          return place(selected, schedule[i] === selected ? null : i)
        if (vacancy !== null && schedule[i]) return place(schedule[i], vacancy)
        selected = schedule[i]
        vacancy = !selected && vacancy !== i ? i : null
        draw()
      }
      button.onkeydown = (e) => {
        if (schedule[i] && ['Delete', 'Backspace'].includes(e.key)) {
          e.preventDefault()
          place(schedule[i], null)
        }
      }
    })
    board.onkeydown = (e) => {
      if (e.key === 'Escape' && !viewer.open) {
        selected = null
        vacancy = null
        draw()
      }
    }
    const viewer = $('photo-viewer')
    const profile = $('guest-profile')
    const image = profile.querySelector('img')
    const title = $('guest-title')
    const detail = $('guest-detail')
    const back = $('guest-back')
    const confirm = $('guest-confirm')
    const prev = $('guest-prev')
    const next = $('guest-next')
    let current
    let available

    function showPicker() {
      profile.hidden = back.hidden = true
      picker.hidden = false
      $('guest-remove').hidden = !schedule[active]
      title.textContent = $('call-guest').textContent
      detail.textContent = `${meetings[active].time} · ${meetings[active].title}`
      if (!viewer.open) viewer.showModal()
      picker.querySelector(`[data-guest="${current}"]`).focus()
    }
    function guestStatus(from, to) {
      if (to === null)
        return from === -1
          ? 'No meeting assigned'
          : `Scheduled for ${meetings[from].time}`
      const time = meetings[to].time
      if (from === -1) return `Available for ${time}`
      if (from === to) return `Current guest · ${time}`
      return schedule[to]
        ? `Swap the ${time} and ${meetings[from].time} guests`
        : `Move from ${meetings[from].time} to ${time}`
    }
    function preview(id) {
      current = id
      picker.hidden = true
      profile.hidden = false
      back.hidden = !call.open
      image.src = src(id)
      image.alt = guests[id]
      const to = call.open ? active : vacancy
      title.textContent = meetings[to]?.title ?? 'Guest photo'
      detail.textContent = guestStatus(schedule.indexOf(id), to)
      confirm.textContent = call.open
        ? 'Confirm guest'
        : to === null
          ? 'Select guest'
          : `Add to ${meetings[to].time}`
      if (!viewer.open) viewer.showModal()
      if (!confirm.hidden && !profile.contains(document.activeElement))
        confirm.focus()
    }
    function zoom(id) {
      const reviewing = verify()
      confirm.hidden = reviewing
      available = reviewing
        ? contacts
        : contacts.filter((guest) => !locked(guest))
      if (!available.length) return
      prev.hidden = next.hidden = available.length === 1
      current = id ?? available[0]
      if (call.open) showPicker()
      else preview(current)
    }
    function step(offset) {
      const index = available.indexOf(current) + offset
      preview(available[(index + available.length) % available.length])
    }
    $('enlarge-photos').onclick = () => zoom(selected)
    $('call-guest').onclick = () => zoom(schedule[active])
    $('guest-remove').onclick = () => {
      viewer.close()
      changeGuest(null)
    }
    prev.onclick = () => step(-1)
    next.onclick = () => step(1)
    back.onclick = showPicker
    $('guest-close').onclick = () => viewer.close()
    viewer.onkeydown = (event) => {
      if (profile.hidden) return
      if (event.key === 'ArrowLeft') step(-1)
      if (event.key === 'ArrowRight') step(1)
    }
    viewer.onclick = (event) => {
      if (event.target === image) {
        if (call.open) showPicker()
        else viewer.close()
      }
      if (event.target === viewer) {
        const { left, right, top, bottom } = viewer.getBoundingClientRect()
        const { clientX: x, clientY: y } = event
        if (x < left || x > right || y < top || y > bottom) viewer.close()
      }
    }
    function changeGuest(id) {
      const previous = schedule[active]
      if (solved(active) || previous === id) return
      if (id) place(id, active)
      else place(previous, null)
      const meeting = meetings[active]
      // Captions belong to the live call. A shared document or game stays
      // mounted so a guest change cannot reset edits, animation or undo.
      if (meeting.guest === 'lion' && (!id || !previous))
        return showCallContent()
      task.querySelector('.call-gallery').outerHTML = renderGallery(
        meeting,
        id && src(id),
        guests[id],
      )
      const label = task.querySelector('.presenting span')
      if (label) label.textContent = shareLabel(meeting, id)
      syncGuest()
    }
    confirm.onclick = () => {
      viewer.close()
      if (call.open) return changeGuest(current)
      if (vacancy !== null) return place(current, vacancy)
      selected = current
      draw()
    }
  }

  return { work, setup, verify, assign, logOut }
}

// Keep the original button in place. The floating profile follows mouse, pen or touch.
function bindPhotos(board, move) {
  let drag,
    suppressClick = false
  const targetAt = (x, y) =>
    document
      .elementFromPoint(x, y)
      ?.closest('.appointment-wrap:has(.appointment:enabled), .photo-tray')

  board.addEventListener(
    'click',
    (e) => {
      if (e.detail && suppressClick) e.stopPropagation()
    },
    true,
  )
  board.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0 || drag) return
    suppressClick = false
    if (board.classList.contains('meetings-complete')) return
    const source = e.target.closest('.photo-tray .contact, .appointment')
    if (!source?.dataset.guest || source.disabled) return
    e.target.setPointerCapture(e.pointerId)
    drag = {
      source,
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      started: e.timeStamp,
    }
  })

  function highlight(x, y) {
    drag.over?.classList.remove('drop-here')
    drag.over = targetAt(x, y)
    drag.over?.classList.add('drop-here')
  }
  // A phone can't fit all eight hours below the sticky tray.
  function scrollDay() {
    if (!drag?.ghost || !board.isConnected) return
    const { x, y } = drag
    const bounds = board.getBoundingClientRect()
    const delta =
      y > window.innerHeight - 55 && bounds.bottom > window.innerHeight
        ? 8
        : y < 105 && bounds.top < 75
          ? -8
          : 0
    if (delta) {
      window.scrollBy(0, delta)
      highlight(x, y)
    }
    drag.frame = requestAnimationFrame(scrollDay)
  }
  board.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) return
    const x = e.clientX,
      y = e.clientY
    if (!drag.ghost) {
      if (Math.hypot(x - drag.x, y - drag.y) < 5) return
      suppressClick = true
      drag.ghost = drag.source.querySelector('img').cloneNode()
      drag.ghost.className = 'moving-photo'
      drag.source.classList.add('moving')
      board.append(drag.ghost)
      drag.frame = requestAnimationFrame(scrollDay)
    }
    drag.x = x
    drag.y = y
    drag.ghost.style.transform = `translate(${x}px, ${y}px) translate(-50%, -60%) rotate(4deg)`
    highlight(x, y)
  })
  function end(e) {
    if (drag?.id !== e.pointerId) return
    const { source, ghost, over } = drag
    // A long press or a completed drag should never open the zoom dialog.
    if (e.timeStamp - drag.started >= 500) suppressClick = true
    cancelAnimationFrame(drag.frame)
    drag = null
    source.classList.remove('moving')
    over?.classList.remove('drop-here')
    ghost?.remove()
    if (!ghost || e.type !== 'pointerup') return
    const target = targetAt(e.clientX, e.clientY)
    if (target)
      move(
        source.dataset.guest,
        target.dataset.drop === undefined ? null : Number(target.dataset.drop),
      )
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    board.addEventListener(type, end)
}
