import { escapeText } from '../ui.js'

// A local simulation of the old welcome email pipeline. Times are
// milliseconds. Only the request settings and playback position are saved.
const hires = [
  {
    id: 41,
    name: 'John',
    buddy: 'Winston',
    note: 'I’m usually by the chess tables on the fourth floor at lunch.',
  },
  {
    id: 42,
    name: 'Mina',
    buddy: 'Rodwitt',
    note: 'I booked Cedar for us at 10. Bring your laptop and we’ll get you set up.',
  },
  {
    id: 43,
    name: 'Berj',
    buddy: 'Kevin',
    note: 'I’ll meet you by the coffee cart after you pick up your badge.',
  },
]
const cached = 10
const delays = [cached, 40, 80, 120, 160]
const defaults = {
  batchSize: 2,
  enabled: [true, true, true],
  users: [cached, 80, 120],
  teams: [40, 80, 120],
}
const incident = { ...defaults, batchSize: 3, teams: [160, 80, cached] }
const reportedPairs = { 41: 43, 42: 42, 43: 41 }
const services = {
  scheduler: 'Scheduler',
  users: 'User Store',
  teams: 'Team Lookup',
  merge: 'Mail Merge',
  relay: 'Mail Relay',
}

// Excerpts of the pre-fix implementation, as shown in the walkthrough.
const source = {
  scheduler: `async function dispatch(ids) {
  const hires = collect(ids, getUser)
  const buddies = collect(ids, getBuddy)
  sendToMerge(await hires, await buddies)
}

function collect(ids, lookup) {
  return inReplyOrder(ids.map(lookup))
}`,
  users: `function getUser(id) {
  const hire = directory.findById(id)
  return contact(hire)
}

function contact(hire) {
  const { id, name, email } = hire
  return { id, name, email }
}`,
  teams: `function getBuddy(id) {
  const buddyId = assignments.get(id)
  return { id, ...profile(buddyId) }
}

function profile(buddyId) {
  const { name, note } = staff.get(buddyId)
  return { name, note }
}`,
  merge: `// Both lists are in reply order.
function mapEmails(hires, buddies) {
  return hires.map((hire, i) =>
    welcome(hire, buddies[i])
  )
}

function welcome(hire, buddy) {
  return {
    id: welcomeId(hire.id),
    to: hire.email,
    body: intro(hire.name, buddy)
  }
}`,
  relay: `function deliver(messages) {
  for (const message of messages) {
    sendOnce(message)
  }
}

function sendOnce(message) {
  if (sent.has(message.id)) return
  mail.send(message.to, message.body)
  sent.add(message.id)
}`,
}

function settings(saved) {
  const config = structuredClone(defaults)
  if ([1, 2, 3].includes(saved?.batchSize)) config.batchSize = saved.batchSize
  // The original replay grouped hires by a time window.
  const oldSize = [25, 50, 100].indexOf(saved?.window) + 1
  if (oldSize) config.batchSize = oldSize
  hires.forEach((_, i) => {
    if (typeof saved?.enabled?.[i] === 'boolean')
      config.enabled[i] = saved.enabled[i]
  })
  for (const key of ['users', 'teams']) {
    const times = saved?.[key]
    if (!Array.isArray(times) || times.length !== hires.length) continue
    // Preserve the order of replies saved with None / Short / Long.
    if (times.every((t) => [0, 50, 100].includes(t)))
      config[key] = times.map((t) => [cached, 80, 160][t / 50])
    else if (times.every((t) => delays.includes(t))) config[key] = [...times]
  }
  return config
}

export function simulateNotifications(saved) {
  const config = settings(saved)
  const selected = hires.flatMap((hire, i) =>
    config.enabled[i]
      ? [{ ...hire, users: config.users[i], teams: config.teams[i] }]
      : [],
  )
  const events = []
  const batchNumbers = {}
  const batches = Math.ceil(selected.length / config.batchSize)
  for (let i = 0; i < batches; i++) {
    const batch = selected.slice(
      i * config.batchSize,
      (i + 1) * config.batchSize,
    )
    const start = events.length ? events.at(-1).at + 1 : 0
    const number = i + 1
    for (const hire of batch) batchNumbers[hire.id] = number
    const ids = batch.map((hire) => '#' + hire.id).join(', ')
    events.push({
      at: start,
      service: 'scheduler',
      input: ids,
      output: 'Batch ' + number,
    })
    for (const hire of batch) {
      for (const service of ['users', 'teams']) {
        const delay = hire[service]
        events.push({
          at: start + delay,
          service,
          input: '#' + hire.id,
          output:
            (service === 'users' ? hire.name : hire.buddy) +
            (delay === cached ? ' · cached' : ''),
        })
      }
    }
    // Reproduce the incident: zip the two response lists in arrival order.
    // Equal latencies preserve the scheduler's request order.
    const users = batch.toSorted((a, b) => a.users - b.users)
    const teams = batch.toSorted((a, b) => a.teams - b.teams)
    const ready = start + Math.max(users.at(-1).users, teams.at(-1).teams)
    users.forEach((user, i) => {
      const assignment = teams[i]
      const output = user.name + ' → ' + assignment.buddy
      events.push({
        at: ready + 5 + i,
        service: 'merge',
        input: `#${user.id} + #${assignment.id}`,
        output,
      })
      events.push({
        at: ready + 15 + i,
        service: 'relay',
        input: output,
        output: 'Delivered',
        user,
        assignment,
      })
    })
  }
  events.sort((a, b) => a.at - b.at)
  const deliveries = events.filter((event) => event.service === 'relay')
  const reproduced =
    batches === 1 &&
    deliveries.length === hires.length &&
    deliveries.every(
      ({ user, assignment }) => assignment.id === reportedPairs[user.id],
    )
  return { config, events, reproduced, batches, batchNumbers }
}

const icons = {
  scheduler: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  users:
    '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14a8 3 0 0 0 16 0V5M4 12a8 3 0 0 0 16 0"/>',
  teams:
    '<circle cx="9" cy="8" r="3"/><path d="M2 20v-2a7 5 0 0 1 14 0v2M16 5a3 3 0 0 1 0 6m2 3q4 1 4 6"/>',
  merge:
    '<path d="M4 3v4c0 5 8 2 8 9M20 3v4c0 5-8 2-8 9M12 16v5m-4-4 4 4 4-4"/>',
  relay: '<path d="m3 3 18 9-18 9 3-9Zm3 9h15"/>',
  doc: '<path d="M5 3h14v18H5ZM9 8h6m-6 4h6m-6 4h4"/>',
  run: '<path fill="currentColor" stroke="none" d="M6 3v18l15-9Z"/>',
  pause: '<path stroke-width="4" d="M7 5v14M17 5v14"/>',
  step: '<path fill="currentColor" stroke="none" d="M4 4v16l12-8Z"/><path d="M19 5v14"/>',
  reset: '<path d="M3 4v6h6M3 10a9 9 0 1 1 2 8"/>',
  back: '<path d="M4 12h16M11 5l-7 7 7 7"/>',
  inbox: '<path d="M3 5h18v14H3ZM3 6l9 7 9-7"/>',
  trace: '<path d="M2 13h5l3-9 4 16 3-7h5"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  comment: '<path d="M3 4h18v13H9l-6 4ZM7 8h10M7 12h6"/>',
  expand: '<path d="m6 9 6 6 6-6"/>',
  match: '<path d="m4 12 5 5L20 6"/>',
  code: '<path d="m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16"/>',
  setup:
    '<path d="M3 7h4m4 0h10M3 17h10m4 0h4"/><circle cx="9" cy="7" r="2"/><circle cx="15" cy="17" r="2"/>',
}
function icon(key) {
  return `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[key]}</svg>`
}

const wires = {
  users: 'M90 60H96Q104 60 104 52V36Q104 28 112 28H125',
  teams: 'M90 60H96Q104 60 104 68V84Q104 92 112 92H125',
  userResponse: 'M237 28H248Q256 28 256 36V52Q256 60 264 60H273',
  teamResponse: 'M237 92H248Q256 92 256 84V68Q256 60 264 60H273',
  relay: 'M365 60H408',
}

function diagram() {
  return `<div class="pipeline" role="group" aria-label="Inspect a service">
    <svg viewBox="0 0 500 120" preserveAspectRatio="none" aria-hidden="true">
      <defs><marker id="mail-arrow" markerWidth="7" markerHeight="8" refX="6" refY="4" markerUnits="userSpaceOnUse" orient="auto"><polygon points="0,0 7,4 0,8" fill="#8296b2"/></marker></defs>
      ${Object.values(wires)
        .map((d) => `<path d="${d}" marker-end="url(#mail-arrow)"/>`)
        .join('')}
      <g class="packets"></g>
    </svg>
    ${Object.entries(services)
      .map(
        ([key, name]) => `
      <button type="button" data-service="${key}" data-inspect title="Inspect ${name}">${icon(key)}${name}</button>`,
      )
      .join('')}
  </div>`
}

function popup(id, title, body) {
  return `<aside id="${id}" class="doc-popup" popover aria-labelledby="${id}-title">
    <header>
      <h4 id="${id}-title">${title}</h4>
      <button type="button" data-inspect popovertarget="${id}" popovertargetaction="hide" aria-label="Close ${title.toLowerCase()}">${icon('close')}</button>
    </header>
    ${body}
  </aside>`
}

const comments = [
  {
    author: 'Erika',
    time: 'Sep 9, 10:24 AM',
    passage: 'Cache hits take 10 ms.',
    text: 'Do we clear the cache when someone changes teams?',
  },
  {
    author: 'Winston',
    time: 'Sep 9, 11:08 AM',
    passage: 'Drop duplicate IDs at the relay.',
    text: 'How long do we keep the delivery receipts?',
  },
]

function commentedText(i) {
  const { author, passage } = comments[i]
  return `<button type="button" class="comment-anchor" data-inspect data-comment="${i}" popovertarget="spec-comments" title="View ${author}’s comment">${passage} ${icon('comment')}</button>`
}

function spec() {
  return `<article class="notification-spec" hidden>
    <header>
      <button type="button" data-inspect data-view="replay">${icon('back')} Back to simulator</button>
      <button type="button" data-inspect popovertarget="spec-comments">${icon('comment')} Comments (${comments.length})</button>
    </header>
    ${popup(
      'spec-comments',
      'Document comments',
      comments
        .map(
          ({ author, time, passage, text }, i) => `
      <article class="doc-comment">
        <header><span aria-hidden="true">${author[0]}</span><b>${author}</b><time>${time}</time></header>
        <button type="button" data-inspect data-passage="${i}" popovertarget="spec-comments" popovertargetaction="hide" title="Go to highlighted text">“${passage}”</button>
        <p>${text}</p>
      </article>`,
        )
        .join(''),
    )}
    <h4>Employee notifications</h4>
    <div>Winston · People Engineering · Approved</div>
    <h5>3.2 &nbsp; Delivery schedule</h5>
    <p>Send the welcome email at 9 AM local time, three business days before the hire’s start date. Use the personal address on file. Most new hires won’t have access to their work account yet.</p>
    <h5>3.3 &nbsp; Welcome emails</h5>
    <p>For each batch, Scheduler sends the same list of hire IDs to two services at once. For each ID, <button type="button" data-inspect data-service="users">User Store</button> returns the hire’s name and address. <button type="button" data-inspect data-service="teams">Team Lookup</button> returns their buddy’s name and a short introduction.</p>
    <p>Managers can reassign buddies up until send time. ${commentedText(0)} Requests that finish together return in queue order.</p>
    <p><button type="button" data-inspect data-service="merge">Mail Merge</button> waits for both lists, then builds one message per hire. <button type="button" data-inspect data-service="relay">Mail Relay</button> delivers the finished messages without changing the body.</p>
    <h5>3.4 &nbsp; Retries</h5>
    <p>Keep the original notification ID on retries. ${commentedText(1)}</p>
  </article>`
}

function ticket() {
  return `<div class="ticket">
    <b>INC-241</b> Last quarter, one batch of welcome emails were sent to John, Berj, and Mina. John and Berj were accidentally sent emails from the wrong buddy. Mina's was correct.
    <button type="button" data-inspect popovertarget="buddy-assignments">See buddy assignments</button>
    ${popup(
      'buddy-assignments',
      'Buddy assignments',
      `
      <table>
        <thead><tr><th>Hire ID</th><th>New hire</th><th>Assigned buddy</th></tr></thead>
        <tbody>${hires.map(({ id, name, buddy }) => `<tr><td>#${id}</td><td>${name}</td><td>${buddy}</td></tr>`).join('')}</tbody>
      </table>`,
    )}
  </div>`
}

function scenario() {
  const options = delays
    .map(
      (ms) =>
        `<option value="${ms}">${ms === cached ? 'Cached' : ms + ' ms'}</option>`,
    )
    .join('')
  return `<div data-panel="setup">
    <p>Adjust each service’s simulated delay to recreate INC-241.</p>
    <div class="batch-size">
      <label>Hires per batch <select data-setting="batchSize"><option>1</option><option>2</option><option>3</option></select></label>
      <span class="batch-count" aria-live="polite"></span>
    </div>
    <table aria-label="Test hires and simulated reply delays">
      <thead>
        <tr><th>Include in test</th><th>Batch</th><th>User Store</th><th>Team Lookup</th></tr>
      </thead>
      <tbody>${hires
        .map(
          ({ id, name }, i) => `<tr>
        <td><label><input type="checkbox" data-setting="enabled" data-index="${i}" aria-label="Include ${name} in test">${name}</label></td>
        <td data-batch="${id}"></td>
        ${['users', 'teams'].map((key) => `<td><select data-setting="${key}" data-index="${i}" aria-label="${name}, simulated ${services[key]} delay">${options}</select></td>`).join('')}
      </tr>`,
        )
        .join('')}</tbody>
    </table>
  </div>`
}

export function notificationDoc() {
  return `<div class="notification-doc">
    ${spec()}
    <section class="notification-replay">
      <div class="replay-heading">
        <h4>Welcome email simulator</h4>
        <button type="button" data-inspect data-view="spec">${icon('doc')} Read spec</button>
      </div>
      ${ticket()}
      ${diagram()}
      <div class="replay-controls">
        <button type="button" data-play="run"></button>
        <button type="button" data-play="step" title="Step forward">${icon('step')} Step</button>
        <button type="button" data-play="reset" title="Restore defaults" aria-label="Restore defaults">${icon('reset')}</button>
        <span class="replay-status" role="status"></span>
      </div>
      <div class="replay-tabs" role="group" aria-label="Replay views">
        <button type="button" data-inspect data-view="setup">${icon('setup')} Test setup</button>
        <button type="button" data-inspect data-view="trace">${icon('trace')} Trace</button>
        <button type="button" data-inspect data-view="inbox">${icon('inbox')} Inbox <span>0</span></button>
        <button type="button" data-inspect data-view="code">${icon('code')} Code</button>
      </div>
      <div class="replay-panels">
        ${scenario()}
        <div data-panel="trace" hidden></div>
        <div data-panel="inbox" hidden></div>
        <div data-panel="code" hidden></div>
      </div>
    </section>
  </div>`
}

const serviceNotes = {
  scheduler: 'Groups queued hire IDs and starts both lookups.',
  users: 'Looks up each hire’s name and email address.',
  teams: 'Looks up the assigned buddy for each hire.',
  merge: 'Takes a hire record and a buddy record and renders the email.',
  relay: 'Delivers each message to the address on the envelope.',
}

function code(service) {
  return `<div class="source-heading"><strong>${services[service]}</strong> Select a service above to switch files.</div>
    <pre tabindex="0"><code>${escapeText(source[service])}</code></pre>`
}

function trace(events, filter) {
  const rows = events.filter((event) => !filter || event.service === filter)
  return `<p>${filter ? `<strong>${services[filter]}</strong> · ${serviceNotes[filter]}` : 'Follow each hire ID through the system. Select a service above to filter.'}</p>
    <table aria-label="Service trace">
      <thead><tr><th>Elapsed</th>${filter ? '' : '<th>Service</th>'}<th>Input</th><th>Output</th></tr></thead>
      <tbody>${rows
        .map(
          ({ at, service, input, output }) => `<tr data-source="${service}">
        <td>${at} ms</td>${filter ? '' : `<td>${services[service]}</td>`}<td>${input}</td><td>${output}</td>
      </tr>`,
        )
        .join('')}</tbody>
    </table>
    ${rows.length ? '' : events.length ? '<p>No requests yet.</p>' : '<p>Run a test or use Step to see one event at a time.</p>'}`
}

function inbox(deliveries, open, reproduced) {
  if (!deliveries.length)
    return '<p>Run a test to see the welcome emails here.</p>'
  return `${reproduced ? '<p>Find the first mismatched IDs in Trace, then check that service’s code.</p>' : ''}
    <div class="mail-columns"><span>New hire</span><span>Assigned buddy</span><span>In email</span></div>
    ${deliveries
      .map(({ user, assignment }) => {
        const expanded = open === user.id
        const correct = user.id === assignment.id
        return `<div class="welcome-mail">
      <button type="button" data-inspect data-letter="${user.id}" aria-expanded="${expanded}" aria-label="${user.name}, assigned ${user.buddy}, email says ${assignment.buddy}">
        <b>${user.name}</b><span>${user.buddy}</span>
        <span class="${correct ? 'correct' : 'mismatch'}">${assignment.buddy} ${icon(correct ? 'match' : 'close')}</span>
        ${icon('expand')}
      </button>
      ${
        expanded
          ? `<article>
        <b>Your first day</b>
        <div>People Ops &lt;welcome@work.example&gt;</div>
        <div>To ${user.name.toLowerCase()}@example.com</div>
        <p>Hi ${user.name},</p>
        <p>Your buddy this week is <b>${assignment.buddy}</b>. They left you a note for Monday.</p>
        <blockquote>${assignment.note}</blockquote>
      </article>`
          : ''
      }
    </div>`
      })
      .join('')}`
}

function showPath(doc, service) {
  const paths = {
    scheduler: ['users', 'teams'],
    users: ['userResponse'],
    teams: ['teamResponse'],
    merge: ['relay'],
  }
  const packets = doc.querySelector('.packets')
  packets.replaceChildren()
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  for (const key of paths[service] ?? []) {
    packets.insertAdjacentHTML(
      'beforeend',
      `<circle r="5" fill="#1a73e8"><animateMotion begin="indefinite" dur="0.38s" fill="freeze" path="${wires[key]}"/></circle>`,
    )
    packets.lastElementChild.firstElementChild.beginElement()
  }
}

export function connectNotifications(call, progress, changed, showFollowUp) {
  const doc = call.querySelector('.notification-doc')
  if (!doc) return
  const find = (selector) => doc.querySelector(selector)
  const saved = progress.notifications
  let run = simulateNotifications(saved)
  let completed = false
  let cursor = 0
  if (
    Number.isInteger(saved?.cursor) &&
    saved.cursor >= 0 &&
    saved.cursor <= run.events.length
  )
    cursor = saved.cursor
  let timer
  let view =
    cursor === 0 ? 'setup' : cursor === run.events.length ? 'inbox' : 'trace'
  let filter
  let open
  const controls = [...doc.querySelectorAll('[data-setting]')]
  const tabs = [...doc.querySelectorAll('.replay-tabs button')]
  const panels = [...doc.querySelectorAll('[data-panel]')]
  const nodes = [...doc.querySelectorAll('.pipeline button')]
  const runButton = find('[data-play="run"]')
  const stepButton = find('[data-play="step"]')
  const resetButton = find('[data-play="reset"]')
  const status = find('.replay-status')
  const finished = () => cursor > 0 && cursor === run.events.length
  // Once Jeff has demonstrated the incident, a new test or a rejoin
  // shouldn't send the conversation back to Winston's opening question.
  let hasReproduced =
    saved?.hasReproduced === true || (finished() && run.reproduced)
  showFollowUp(hasReproduced)

  function showView() {
    const events = run.events.slice(0, cursor)
    const deliveries = events.filter((event) => event.service === 'relay')
    find('[data-view="inbox"] span').textContent = deliveries.length
    for (const tab of tabs)
      tab.setAttribute('aria-pressed', String(tab.dataset.view === view))
    for (const panel of panels) panel.hidden = panel.dataset.panel !== view
    for (const node of nodes)
      node.setAttribute(
        'aria-pressed',
        String(
          (view === 'trace' || view === 'code') &&
            node.dataset.service === filter,
        ),
      )
    if (view === 'trace') {
      const panel = find('[data-panel="trace"]')
      panel.innerHTML = trace(events, filter)
      panel.scrollTop = finished() ? 0 : panel.scrollHeight
    } else if (view === 'code') {
      const panel = find('[data-panel="code"]')
      panel.innerHTML = code(filter)
      panel.scrollTop = 0
    } else if (view === 'inbox') {
      find('[data-panel="inbox"]').innerHTML = inbox(
        deliveries,
        open,
        finished() && run.reproduced && !completed,
      )
    }
  }

  function draw() {
    const { config, batches, events, reproduced } = run
    const event = events[cursor - 1]
    for (const field of controls) {
      const { setting, index } = field.dataset
      if (setting === 'enabled') field.checked = config.enabled[index]
      else
        field.value =
          index === undefined ? config.batchSize : config[setting][index]
      field.disabled =
        completed ||
        Boolean(timer) ||
        (index !== undefined && setting !== 'enabled' && !config.enabled[index])
    }
    for (const cell of doc.querySelectorAll('[data-batch]'))
      cell.textContent = run.batchNumbers[cell.dataset.batch] ?? '—'
    find('.batch-count').textContent =
      batches === 1 ? '1 batch' : batches + ' batches'
    runButton.innerHTML = timer
      ? icon('pause') + ' Pause'
      : icon('run') +
        (finished() ? ' Replay' : cursor ? ' Resume' : ' Run test')
    runButton.disabled = !events.length || completed
    stepButton.disabled = !events.length || finished() || completed
    resetButton.disabled = completed
    for (const node of nodes)
      node.classList.toggle('active', node.dataset.service === event?.service)
    status.classList.toggle('reproduced', finished() && reproduced)
    if (finished()) {
      const wrong = events.filter(
        (e) => e.service === 'relay' && e.user.id !== e.assignment.id,
      ).length
      status.textContent = reproduced
        ? 'Incident reproduced'
        : wrong
          ? 'Different mismatch'
          : 'No mismatch'
    } else {
      status.textContent = event
        ? `${event.at} ms · ${services[event.service]}`
        : events.length
          ? 'Ready to test'
          : 'Select a hire'
    }
    showView()
  }

  function save() {
    progress.notifications = { ...run.config, cursor, hasReproduced }
    changed()
  }

  function stop() {
    clearTimeout(timer)
    timer = null
  }
  call.addEventListener('close', stop, { once: true })

  function advance(playing) {
    stop()
    if (!doc.isConnected || !call.open || call.classList.contains('completed'))
      return
    if (finished()) {
      cursor = 0
      open = filter = null
      view = 'trace'
    }
    if (view === 'setup' || view === 'code') {
      filter = null
      view = 'trace'
    }
    cursor++
    showPath(doc, run.events[cursor - 1].service)
    if (finished()) view = 'inbox'
    else if (playing) timer = setTimeout(() => advance(true), 410)
    if (finished() && run.reproduced && !hasReproduced) {
      hasReproduced = true
      showFollowUp(true)
    }
    draw()
    save()
    if (finished() && run.reproduced)
      call.querySelector('#call-answer').scrollIntoView({ block: 'nearest' })
  }

  function restart(config) {
    stop()
    run = simulateNotifications(config)
    cursor = 0
    filter = open = null
    view = 'setup'
    showPath(doc)
    draw()
    save()
  }

  doc.onchange = (event) => {
    const field = event.target
    const { setting, index } = field.dataset
    if (!setting) return
    const config = run.config
    if (setting === 'batchSize') config.batchSize = Number(field.value)
    else
      config[setting][index] =
        setting === 'enabled' ? field.checked : Number(field.value)
    restart(config)
  }

  runButton.onclick = () => {
    if (timer) {
      stop()
      draw()
    } else advance(true)
  }
  stepButton.onclick = () => advance(false)
  resetButton.onclick = () => restart()
  doc.onclick = (event) => {
    const button = event.target.closest('[data-inspect]')
    if (!button) return
    if (button.hasAttribute('popovertarget')) {
      const { comment, passage } = button.dataset
      if (passage !== undefined) {
        const anchor = find(`[data-comment="${passage}"]`)
        anchor.focus()
        anchor.scrollIntoView({ block: 'nearest' })
      } else if (button.getAttribute('popovertarget') === 'spec-comments') {
        doc.querySelectorAll('.doc-comment').forEach((card, i) => {
          card.classList.toggle('selected', String(i) === comment)
        })
      }
      return
    }
    const { service, view: next, letter } = button.dataset
    if (next === 'spec' || next === 'replay' || next === 'code' || service) {
      const reading = next === 'spec'
      if (timer) {
        stop()
        draw()
      }
      find('.notification-spec').hidden = !reading
      find('.notification-replay').hidden = reading
      if (next === 'code') {
        filter ??= 'scheduler'
        view = 'code'
        showView()
        return
      }
      if (service) {
        if (view === 'code' || (!cursor && view !== 'trace')) {
          filter = service
          view = 'code'
        } else {
          filter = filter === service && view === 'trace' ? null : service
          view = 'trace'
        }
      }
      if (reading) find('[data-view="replay"]').focus({ preventScroll: true })
      else if (next === 'replay')
        find('[data-view="spec"]').focus({ preventScroll: true })
      else
        find(`.pipeline [data-service="${service}"]`).focus({
          preventScroll: true,
        })
    } else if (letter) {
      open = Number(letter) === open ? null : Number(letter)
    } else {
      filter = null
      view = next
    }
    showView()
    if (letter) {
      const row = find(`[data-letter="${letter}"]`)
      row.focus({ preventScroll: true })
      row.parentElement.scrollIntoView({ block: 'nearest' })
    }
  }
  draw()

  return function finish() {
    stop()
    completed = true
    // Keep a solved incident available for inspection even when Jeff
    // identified the function without needing to run the simulator.
    if (!run.reproduced) run = simulateNotifications(incident)
    cursor = run.events.length
    view = 'inbox'
    filter = open = null
    showPath(doc)
    draw()
    status.textContent = 'INC-241 · Example run'
  }
}
