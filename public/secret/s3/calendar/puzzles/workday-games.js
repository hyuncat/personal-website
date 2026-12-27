// The spare slot is below the bottom middle key. Keep the original shuffle
// so saved moves (positions, not labels) still work on the numbered lock.
export const keypadStart = '4715_32968'
const keypadOrder = '123456789_'

export function slide(tiles, from) {
  const gap = tiles.indexOf('_')
  const row = (i) => Math.floor(i / 3)
  const col = (i) => (i === 9 ? 1 : i % 3)
  if (
    !Number.isInteger(from) ||
    from < 0 ||
    from > 9 ||
    Math.abs(row(gap) - row(from)) + Math.abs(col(gap) - col(from)) !== 1
  )
    return tiles
  const next = [...tiles]
  next[gap] = next[from]
  next[from] = '_'
  return next.join('')
}

export function keypadSolved(tiles) {
  return tiles === keypadOrder
}

// Hatched cells (~) block movement and transmit light.
// The two diagonal mirrors turn an eastbound ray north and vice versa.
const island = [
  '~~...~..~',
  '~..#....*',
  '~.......~',
  '~...~~..~',
  '~.......~',
  '>.....#.~',
  '~..~...~~',
].join('')
const source = island.indexOf('>')
const star = island.indexOf('*')
const directions = { l: -1, r: 1, u: -9, d: 9 }
export const roomStart = {
  player: 38,
  mirrors: [48, 23],
  broken: false,
  visited: false,
}

function neighbor(position, delta) {
  const to = position + delta
  if (to < 0 || to >= island.length || Math.abs((to % 9) - (position % 9)) > 1)
    return -1
  return to
}

export function step(room, direction) {
  const delta = directions[direction]
  if (!delta) return room
  const player = neighbor(room.player, delta)
  if (island[player] !== '.' && !(player === star && room.broken)) return room
  const mirrors = [...room.mirrors]
  const push = mirrors.indexOf(player)
  if (push !== -1) {
    const to = neighbor(player, delta)
    if (island[to] !== '.' || mirrors.includes(to)) return room
    mirrors[push] = to
  }
  // Moving a mirror again can't rebuild the block. Undo restores both
  // milestones, including whether Jeff has actually read the formula.
  const broken =
    room.broken || (push !== -1 && beam({ mirrors }).at(-1) === star)
  return { player, mirrors, broken, visited: room.visited || player === star }
}

export function beam({ mirrors }) {
  const path = [source]
  let delta = 1
  for (;;) {
    const next = neighbor(path.at(-1), delta)
    if (next < 0) return path
    path.push(next)
    if (next === star || island[next] === '#') return path
    if (mirrors.includes(next)) delta = delta === 1 ? -9 : 1
  }
}

const icon = (path) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="${path}"/></svg>`

// Google Material Icons (MdUndo and MdReplay from react-icons/md).
const sheetIcons = {
  undo: 'M12.5 8c-2.65 0-5.05.99-6.9 2.6L2 7v9h9l-3.62-3.62c1.39-1.16 3.16-1.88 5.12-1.88 3.54 0 6.55 2.31 7.6 5.5l2.37-.78C21.08 11.03 17.15 8 12.5 8z',
  reset:
    'M12 5V1L7 6l5 5V7c3.31 0 6 2.69 6 6s-2.69 6-6 6-6-2.69-6-6H4c0 4.42 3.58 8 8 8s8-3.58 8-8-3.58-8-8-8z',
}

function controls(walk) {
  const actionIcon = (name, keypadPath) =>
    walk
      ? `<svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="${sheetIcons[name]}"/></svg>`
      : icon(keypadPath)
  const movement = `
    <button type="button" class="sheet-help" popovertarget="move-help" aria-label="How to move" title="How to move">?</button>
    <div id="move-help" popover>Use the arrow keys or swipe to move your cursor.</div>
    <button type="button" data-action="l" aria-label="Move left">←</button>
    <button type="button" data-action="u" aria-label="Move up">↑</button>
    <button type="button" data-action="d" aria-label="Move down">↓</button>
    <button type="button" data-action="r" aria-label="Move right">→</button>`
  return `<div class="game-tools">
    ${walk ? movement : ''}
    <button type="button" data-action="undo" aria-label="Undo" title="Undo">${actionIcon('undo', 'M9 4 3 10l6 6M3 10h11a6 6 0 0 1 0 12h-3')}</button>
    <button type="button" data-action="reset" aria-label="Reset" title="Reset">${actionIcon('reset', 'M3 4v6h6M3 10a9 9 0 1 1 2 8')}</button>
  </div>`
}

const bands = { red: '12', yellow: '34', cyan: '567', blue: '89' }

export function door() {
  return `<div class="game-share private-door">
    <div class="door-stage">
      <img class="restroom-photo" src="/secret/s3/calendar/art/workday/restroom.png"
        alt="" width="510" height="680" draggable="false">
      <div class="lock-view">
        <div class="door-plate">
          <div class="lock-status" aria-hidden="true">
            ${icon('M6 10h12v11H6z M8 10V7a4 4 0 0 1 8 0v3 M12 15v2')}
            ${icon('M6 10h12v11H6z M8 10V6a4 4 0 0 1 8 0 M12 15v2')}
          </div>
          <div class="sliders" role="group" aria-label="Slide the keys into order from 1 to 9">
            ${[...keypadStart.replace('_', '')]
              .map((c) => {
                const band = Object.keys(bands).find((color) =>
                  bands[color].includes(c),
                )
                return `<button type="button" data-key="${c}" data-band="${band}">${c}</button>`
              })
              .join('')}
          </div>
          ${controls(false)}
        </div>
      </div>
      <span class="sr-only" role="status"></span>
    </div>
  </div>`
}

// The nine-column island doubles as a sheet. Its selected cell
// follows Jeff. Hatched cells let light through, protected cells stop it.
const column = (i) => String.fromCharCode(65 + (i % 9))
const row = (i) => Math.floor(i / 9) + 1
const cell = (i) => column(i) + row(i)
// Widen B and G just as in a sheet. Each word, cursor and formula
// reference belongs to exactly one cell, even on a narrow screen.
const widths = [27, 90, 27, 27, 27, 27, 78, 27, 30]
const width = (i) => widths[i % 9]
const xy = (i) => [
  32 + widths.slice(0, i % 9).reduce((a, b) => a + b, 0) + width(i) / 2,
  42 + Math.floor(i / 9) * 34,
]
const references = [
  { index: 37, value: 'HANGOUT', color: '#38805a' },
  { index: 42, value: 'CHOPPY', color: '#966718' },
  { index: 19, value: 'FEEDBACK', color: '#4875b3' },
]
const referenceAt = (i) => references.find(({ index }) => index === i)
// Keep the vertical beam straight beside the words in a wide column.
const symbolWidth = (i) => (width(i) > 30 ? 20 : width(i))
const symbolOffset = (i) => (width(i) - symbolWidth(i)) / 2

function sheetCell(tile, i) {
  const [x, y] = xy(i)
  const quadrant = (row(i) > 3 ? 2 : 0) + (i % 9 >= 4 ? 1 : 0)
  const fill =
    tile === '~'
      ? 'url(#unavailable)'
      : tile === '#'
        ? '#475569'
        : ['#e8f0fe', '#fce8e6', '#e6f4ea', '#fef7e0'][quadrant]
  const left = x - width(i) / 2
  const ref = referenceAt(i)
  const text = ref
    ? `<text data-cell="${cell(i)}" x="${left + 3}" y="${y}" fill="${ref.color}">${ref.value}</text>`
    : ''
  return `<rect x="${left}" y="${y - 17}" width="${width(i)}" height="34" fill="${fill}" stroke="#c9d2db" stroke-width=".8"/>${text}`
}

function beamText(path, { mirrors, player }) {
  return path
    .map((position, i) => {
      if (
        !i ||
        position === star ||
        island[position] === '#' ||
        mirrors.includes(position) ||
        position === player
      )
        return ''
      const horizontal = position - path[i - 1] === 1
      const [x, y] = xy(position)
      const dx = horizontal ? 0 : symbolOffset(position)
      const dy = horizontal && referenceAt(position) ? -11 : 0
      const ray = horizontal
        ? '-'.repeat(Math.floor(width(position) / 13))
        : '|'
      return `<text x="${x + dx}" y="${y + dy}">${ray}</text>`
    })
    .join('')
}

function formula() {
  const [hangout, choppy, feedback] = references.map(
    ({ index, color }) => `<b style="color:${color}">${cell(index)}</b>`,
  )
  // Keep the outside of HANGOUT and replace NGOU with PPY, a space
  // and everything before the first D in FEEDBACK.
  return `=REPLACE(${hangout},3,4,<wbr>RIGHT(${choppy},3)&amp;" "&amp;<wbr>LEFT(${feedback},<wbr>FIND("D",${feedback})-1))`
}

export function workspace() {
  return `<div class="game-share star-room">
    <div class="sheet-bar">
      <span class="address"></span><i aria-hidden="true">ƒx</i>
      <span class="formula"></span>
      <code class="unlocked" hidden>${formula()}</code>
    </div>
    <div class="island">
      <svg viewBox="0 0 392 263" role="img" aria-label="Move Jeff's blue selection with the arrow keys or swipe. Hatched cells and hash marks block movement. Slash mirrors turn the beam. It crosses hatched cells and stops at a hash mark. Light breaks the asterisk block at I2. Move there to inspect it.">
        <defs>
          <pattern id="unavailable" patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)">
            <rect width="6" height="6" fill="#b8c4d2"/>
            <rect width="2" height="6" fill="#929fb0"/>
          </pattern>
        </defs>
        <rect width="392" height="263" fill="#f8fafd"/>
        <g text-anchor="middle" fill="#444746" font-size="12" font-weight="500">
          ${Array.from({ length: 9 }, (_, i) => `<g data-col="${column(i)}" transform="translate(${xy(i)[0]} 0)"><rect x="${-width(i) / 2}" width="${width(i)}" height="25"/><text y="17">${column(i)}</text></g>`).join('')}
          ${Array.from({ length: 7 }, (_, i) => `<g data-row="${i + 1}" transform="translate(0 ${xy(i * 9)[1]})"><rect y="-17" width="32" height="34"/><text x="16" y="4">${i + 1}</text></g>`).join('')}
        </g>
        ${Array.from(island, sheetCell).join('')}
        <g class="sheet-text" text-anchor="middle">
          ${Array.from(island, (tile, i) => (tile === '#' ? `<text fill="white" transform="translate(${xy(i)})">#</text>` : '')).join('')}
          <text class="source" transform="translate(${xy(source)})">&gt;</text>
          <g class="goal" transform="translate(${xy(star)})">
            <rect x="-14.5" y="-16.5" width="29" height="33"/>
            <text>*</text>
          </g>
          <g class="light-path"></g>
          ${roomStart.mirrors.map(() => '<g class="mirror"><rect y="-16.5" height="33"/><text>/</text></g>').join('')}
          <g class="collaborator">
            <g class="editor-label">
              <rect width="27" height="16" rx="2"/>
              <text x="13.5" y="8" fill="white">Jeff</text>
            </g>
            <rect class="selection" y="-16" height="32" fill="none" stroke="currentColor" stroke-width="2"/>
            <rect class="handle" y="12" width="6" height="6" stroke="white"/>
          </g>
        </g>
      </svg>
      <span class="sr-only" role="status"></span>
    </div>
    ${controls(true)}
  </div>`
}

function drawRoom(game, room) {
  const path = beam(room)
  const { player, mirrors, broken } = room
  const move = (sprite, index, dx = 0) => {
    const [x, y] = xy(index)
    sprite.style.transform = `translate(${x + dx}px, ${y}px)`
  }
  const editor = game.querySelector('.collaborator')
  move(editor, player)
  const half = width(player) / 2
  const selection = editor.querySelector('.selection')
  selection.setAttribute('x', 1 - half)
  selection.setAttribute('width', width(player) - 2)
  editor.querySelector('.handle').setAttribute('x', half - 5)
  // Keep Jeff's name off the beam, mirrors, words and other symbols.
  const canLabel = (i) =>
    (island[i] === '.' || island[i] === '~') &&
    !referenceAt(i) &&
    !mirrors.includes(i) &&
    !path.includes(i)
  const label = ['u', 'd', 'l', 'r'].find((dir) =>
    canLabel(neighbor(player, directions[dir])),
  )
  const tag = editor.querySelector('.editor-label')
  const dx = label === 'l' ? -half - 27 : label === 'r' ? half : -half
  const dy = label === 'd' ? 16 : label === 'u' ? -32 : -16
  tag.style.display = label ? '' : 'none'
  tag.setAttribute('transform', `translate(${dx} ${dy})`)
  game.querySelectorAll('.mirror').forEach((mirror, i) => {
    const position = mirrors[i]
    const block = mirror.querySelector('rect')
    const size = referenceAt(position) ? symbolWidth(position) : width(position)
    block.setAttribute('x', (1 - size) / 2)
    block.setAttribute('width', size - 1)
    move(mirror, position, (width(position) - size) / 2)
    mirror.classList.toggle('lit', path.includes(position))
  })
  game.querySelector('.light-path').innerHTML = beamText(path, room)
  game.classList.toggle('broken', broken)
  game.querySelector('.address').textContent = cell(player)
  const value = referenceAt(player)?.value ?? ''
  game.querySelector('.formula').textContent = value
  game.querySelector('.unlocked').hidden = player !== star
  for (const header of game.querySelectorAll('[data-col], [data-row]')) {
    header.classList.toggle(
      'selected',
      header.dataset.col === column(player) ||
        Number(header.dataset.row) === row(player),
    )
  }
  const content =
    player === star ? game.querySelector('.unlocked').textContent : value
  game.querySelector('[role=status]').textContent =
    `Jeff ${cell(player)} ${content}. Mirrors ${mirrors.map(cell).join(' and ')}. Beam from ${cell(source)} to ${cell(path.at(-1))}. Asterisk ${cell(star)} ${broken ? 'open' : 'blocked'}.`
}

function drawKeypad(game, tiles) {
  for (const button of game.querySelectorAll('[data-key]')) {
    const i = tiles.indexOf(button.dataset.key)
    const column = i === 9 ? 1 : i % 3
    const row = Math.floor(i / 3)
    button.style.transform = `translate(${column * 100}%,${row * 100}%)`
    button.setAttribute(
      'aria-label',
      `${button.textContent}, ${button.dataset.band}, row ${row + 1}, column ${column + 1}`,
    )
    button.setAttribute(
      'aria-disabled',
      String(game.classList.contains('solved') || slide(tiles, i) === tiles),
    )
  }
}

function bindGestures(board, getState, play) {
  let start
  let dragged = false
  board.onclick = (e) => {
    if (dragged && e.detail) e.stopPropagation()
  }
  board.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return
    dragged = false
    const tile = e.target.closest('[data-key]')
    if (tile?.getAttribute('aria-disabled') === 'true') return
    if (!tile && !board.classList.contains('island')) return
    start = { x: e.clientX, y: e.clientY, tile, state: getState() }
    if (tile) {
      const gap = start.state.indexOf('_')
      const from = start.state.indexOf(tile.dataset.key)
      start.from = from
      start.horizontal = Math.abs(gap - from) === 1
      start.sign = Math.sign(gap - from)
    }
    const target = tile ?? board
    target.setPointerCapture(e.pointerId)
  }
  board.onpointermove = (e) => {
    if (!start?.tile || !e.isPrimary) return
    const { x, y, tile, horizontal, sign } = start
    const distance = horizontal ? e.clientX - x : e.clientY - y
    const offset =
      sign * Math.max(0, Math.min(tile.offsetWidth, sign * distance))
    tile.style.translate = horizontal ? `${offset}px` : `0 ${offset}px`
  }
  function release(e) {
    if (!start || !e.isPrimary) return
    const { x, y, tile, from, sign, horizontal, state } = start
    start = null
    if (tile) tile.style.translate = ''
    if (e.type !== 'pointerup' || state !== getState()) return
    const dx = e.clientX - x,
      dy = e.clientY - y
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 10) return
    if (tile) {
      // A drag may also synthesize a click. Only the drag should count.
      dragged = true
      if (sign * (horizontal ? dx : dy) >= 10) {
        tile.style.transition = 'none'
        play(String(from))
        requestAnimationFrame(() => (tile.style.transition = ''))
      }
    } else if (Math.abs(dx) > Math.abs(dy)) play(dx > 0 ? 'r' : 'l')
    else play(dy > 0 ? 'd' : 'u')
  }
  board.onpointerup = board.onpointercancel = release
}

function fromArrow(tiles, dir) {
  const gap = tiles.indexOf('_')
  if (gap === 9) return dir === 'd' ? 7 : -1
  if (gap === 7 && dir === 'u') return 9
  return gap - { l: -1, r: 1, u: -3, d: 3 }[dir]
}

// Store only legal moves. Replaying them restores the board and undo history
// when the player leaves a call or reloads the calendar.
export function connectGame(call, progress, changed, setSolved, completed) {
  const game = call.querySelector('.game-share')
  call.onkeydown = null
  if (!game) return
  const door = game.classList.contains('private-door')
  const lock = game.querySelector('.lock-view')
  const history = [door ? keypadStart : roomStart]
  const key = door ? 'doorMoves' : 'starMoves'
  let moves = ''
  function solved(state) {
    return door ? keypadSolved(state) : state.visited
  }
  function advance(action) {
    const state = history.at(-1)
    if (door && solved(state)) return false
    const next = door ? slide(state, Number(action)) : step(state, action)
    if (next === state) return false
    history.push(next)
    moves += action
    return true
  }
  if (typeof progress[key] === 'string') {
    for (const action of progress[key]) if (!advance(action)) break
  }
  // Previews and older saves may have a completed call without its moves.
  // Reopen a completed sheet at the formula, keeping the player's layout.
  if (completed && door) history.push(keypadOrder)
  else if (completed) {
    const room = history.at(-1)
    const mirrors = room.broken ? room.mirrors : [49, 13]
    history.push({ player: star, mirrors, broken: true, visited: true })
  }
  // A dev preview belongs to the meeting, not the current guest. Never
  // overwrite the player's moves or honor the preview outside development.
  const template =
    door && !solved(history.at(-1))
      ? document.getElementById('keypad-preview')?.content.firstElementChild
      : null
  const skip = template?.cloneNode(true)
  if (skip) {
    call.querySelector('.chat-sender').append(skip)
    skip.onclick = () => {
      if (progress.keypadPreview) delete progress.keypadPreview
      else progress.keypadPreview = true
      draw()
      changed()
    }
  }
  function draw() {
    const previewing = skip && progress.keypadPreview
    const state = previewing ? keypadOrder : history.at(-1)
    const done = solved(state)
    game.classList.toggle('solved', done)
    if (door) {
      if (skip) {
        skip.textContent = previewing
          ? template.dataset.back
          : template.textContent
        skip.title = previewing ? template.dataset.back : template.title
        if (done && !previewing) skip.remove()
      }
      drawKeypad(game, state)
      lock.inert = done
      const status = game.querySelector('[role=status]')
      status.textContent = ''
      if (done) {
        // Wait for the door itself. Restored games and reduced motion have
        // no pending transitions, so the question is available immediately.
        const opened = () => {
          if (!call.contains(game) || !lock.inert) return
          status.textContent =
            'Restroom unlocked. The bathroom is full of chickens, including one on the toilet.'
          setSolved(true)
        }
        const transitions = lock.getAnimations()
        if (transitions.length)
          Promise.allSettled(transitions.map((t) => t.finished)).then(opened)
        else opened()
        return
      }
    } else drawRoom(game, state)
    for (const el of game.querySelectorAll('[data-action]')) {
      const disabled = el.dataset.action.length > 1 && !moves
      // Disabling a focused control would send the next arrow key to the page.
      if (disabled && el === document.activeElement)
        call.querySelector('#call-title').focus({ preventScroll: true })
      el.disabled = disabled
    }
    setSolved(done)
  }
  function play(action) {
    if (call.classList.contains('completed')) return
    if (action === 'reset') {
      history.length = 1
      moves = ''
    } else if (action === 'undo') {
      if (!moves) return
      history.pop()
      moves = moves.slice(0, -1)
    } else if (!advance(action)) return
    progress[key] = moves
    draw()
    changed()
  }
  if (completed) return draw()
  game.onclick = (e) => {
    const button = e.target.closest('button')
    if (!button) return
    if (button.dataset.key)
      play(String(history.at(-1).indexOf(button.dataset.key)))
    else if (button.dataset.action) play(button.dataset.action)
  }
  bindGestures(
    game.querySelector('.sliders, .island'),
    () => history.at(-1),
    play,
  )
  const arrows = {
    ArrowLeft: 'l',
    ArrowRight: 'r',
    ArrowUp: 'u',
    ArrowDown: 'd',
    a: 'l',
    d: 'r',
    w: 'u',
    s: 'd',
  }
  call.onkeydown = (e) => {
    if (
      e.altKey ||
      e.metaKey ||
      e.ctrlKey ||
      lock?.inert ||
      call.querySelector('#call-view').getAttribute('aria-pressed') === 'true'
    )
      return

    if (e.target.tagName === 'INPUT') return
    const dir = arrows[e.key]
    if (!dir && e.key !== 'z') return
    e.preventDefault()
    if (e.key === 'z') play('undo')
    else if (!door) play(dir)
    else {
      const from = fromArrow(history.at(-1), dir)
      if (from >= 0 && from <= 9) play(String(from))
    }
  }
  draw()
}
