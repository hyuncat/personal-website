import { $, seq } from '../ui.js'
import {
  startGame,
  finished,
  valueAt,
  opening,
  hasWon,
  commit,
  pass,
  placement,
  opponent,
  marks,
  known,
  moves,
  nameOf,
  premium,
  size,
  tray,
  homeSlots,
  relocate,
  misplacedTiles,
  score,
} from './table-game.js'

const stone = (letter, pos) =>
  `<span class="stone">${letter}<sup>${valueAt(pos, letter)}</sup></span>`
const slotsHTML = (n, offset) =>
  seq(
    n,
    (i) =>
      `<button type="button" data-pos="${i + offset}" tabindex="${offset || !i ? 0 : -1}"></button>`,
  )
const seat = (label, id) => `<div class="seat" id="${id}-seat">
  <span><span class="seat-name" id="${id}-name">${label}</span><strong id="${id}-score"></strong></span>
  <div id="${id}-rack" class="tile-tray" role="group" aria-label="${label} · rack">
    ${id === 'lower' ? slotsHTML(7, tray) : ''}
  </div>
  <span class="gain" id="${id}-gain"></span>
</div>`

const work = `<div id="word-table">
  <div class="tabletop">
    ${seat('Sarah', 'upper')}
    <div id="board-view">
      <div id="word-board" role="group" aria-label="Word board">${slotsHTML(tray, 0)}</div>
    </div>
    ${seat('You', 'lower')}
    <div class="table-tools">
      <button type="button" id="mix">Shuffle</button>
      <button type="button" id="recall">Recall</button>
      <button type="button" id="undo-tile">Undo</button>
      <button type="button" id="magnify" aria-pressed="false">Zoom</button>
      <button type="button" id="play-word">Play</button>
    </div>
    <div id="table-msg" role="status"></div>
  </div>
  <aside>
    <h3>Scorecard <span id="tile-count"></span></h3>
    <div class="plays"></div>
    <div id="word-info" aria-live="polite"></div>
    <div class="game-options">
      <button type="button" id="pass-turn">Pass</button>
      <button type="button" id="rematch">New game</button>
    </div>
  </aside>
</div>
<div class="table-panel">
  <form id="table-check">
    <div class="flex between">
      <label for="lookup-word">Dictionary</label>
      <span role="status" id="lookup-result"></span>
    </div>
    <div class="flex">
      <input id="lookup-word" aria-label="Word to check" maxlength="15" required pattern="[A-Za-z]{2,15}" autocomplete="off" spellcheck="false" placeholder="Look up a word">
      <button type="submit">Check</button>
    </div>
    <p class="sub">Crossplay rules apply. Uncached words go to <a rel="noreferrer" target="_blank" href="https://www.scrabbleplayers.org/cgi-bin/word.pl">NASPA</a> for an NWL2023 check.</p>
  </form>
  <details>
    <summary>Earlier plays <span>${opening.length}</span></summary>
    <ol class="opening-plays">${opening
      .map(
        ({ word, start, step, total }, i) =>
          `<li><span>${i % 2 ? 'Sarah' : 'You'}</span> ${word} <span>${start} ${step === 1 ? '→' : '↓'}</span><strong>+${total}</strong></li>`,
      )
      .join('')}</ol>
  </details>
</div>
<details class="table-help"><summary>How to play</summary>
<p>To beat Sarah, finish ahead on points with the right eight letters on the marked squares, in any order.</p>
<p>Drag tiles or tap a tile and its destination. Swap two loose letters, slide them along your rack, or tap a loose board tile twice to take it back. Recall returns your loose tiles.</p>
<p>With a keyboard, focus a square, choose a direction with the arrow keys and type your tiles. Skip letters already on the board. Backspace undoes a change.</p>
<p>Connect your tiles to an existing word in one straight line. A sweep uses all seven tiles for 40 extra points. 2L doubles a new letter and 3L triples it. 2W and 3W multiply each new word on that square. A letter in two words scores twice.</p>
<p>Both players refill from the same bag. When it runs out, each player takes one last turn. Leftover letters don’t cost points. A pass uses your turn. Four consecutive passes end the game.</p>
<p>The three tiles worth zero are blanks already played. Select a play on the scorecard to review it.</p>
</details>`

const checked = new Map()
async function valid(word) {
  if (known.has(word)) return true
  if (word.length === 2) return false // All 107 playable pairs are in known.
  if (checked.has(word)) return checked.get(word)
  const response = await fetch(
    '/secret/s3/calendar/word?word=' + encodeURIComponent(word),
    // Leave time for the round trip around the server's 15-second lookup.
    { signal: AbortSignal.timeout(18_000) },
  )
  if (!response.ok) throw Error('Lookup unavailable')
  const result = await response.json()
  if (result.word !== word || typeof result.valid !== 'boolean')
    throw Error('Invalid lookup')
  checked.set(word, result.valid)
  return result.valid
}

// Rebuild from the player's moves instead of trusting saved scores or HTML.
function restore(progress) {
  const game = startGame()
  try {
    for (const saved of progress.plays ?? []) {
      if (finished(game)) break
      const draft = new Map(saved)
      for (const [pos, ch] of draft)
        if (
          !Number.isInteger(pos) ||
          typeof ch !== 'string' ||
          !/^[A-Z]$/.test(ch)
        )
          throw Error()
      const move = draft.size ? score(game.board, draft) : pass
      // A saved placement can form different crosses after an opening change.
      // Keep the valid prefix, including words NASPA approved for this game.
      if (
        !move ||
        move.words.some(
          ({ word }) => !known.has(word) && !progress.approved?.includes(word),
        )
      )
        break
      commit(game, move)
      if (!finished(game)) commit(game, opponent(game))
    }
    if (!progress.done || hasWon(game)) return game
  } catch {
    // An older save may use the disconnected board or the previous deal.
  }
  const fresh = startGame()
  if (progress.done)
    for (const m of moves) commit(fresh, placement(fresh.board, m))
  return fresh
}

export default function acrossTheTable({ progress, changed, finishPuzzle }) {
  let game = restore(progress)
  let turn = game.log.length
  let slots = progress.slots
  if (
    (progress.plays?.length ?? 0) !== Math.ceil(turn / 2) ||
    !Array.isArray(slots) ||
    slots.length !== game.racks[0].length ||
    new Set(slots).size !== slots.length ||
    slots.some(
      (p) =>
        !Number.isInteger(p) || p < 0 || p >= tray + 7 || game.board.has(p),
    )
  )
    slots = homeSlots().slice(0, game.racks[0].length)
  let table, cells, plays, view
  let selected = null,
    reviewing = null,
    busy = false
  const undo = []
  const draft = () =>
    new Map(
      slots.map((p, i) => [p, game.racks[0][i]]).filter(([p]) => p < tray),
    )

  function save() {
    progress.plays = game.log
      .filter((_, i) => i % 2 === 0)
      .map((m) => [...m.fresh])
    progress.approved = game.log.flatMap((move) =>
      move.words.map(({ word }) => word).filter((word) => !known.has(word)),
    )
    progress.slots = slots
    changed()
  }

  const won = () => !busy && hasWon(game)
  function draw() {
    const { board, scores, log, racks } = game
    const done = finished(game)
    const active = !done && !busy
    const placed = active ? draft() : new Map()
    const details = log[reviewing]
    const last = log.at(-1)
    const value = placed.size ? score(board, placed) : null
    const misplaced =
      placed.size && !value ? misplacedTiles(board, placed) : null

    $('upper-score').textContent = scores[1]
    $('lower-score').textContent = scores[0]
    $('lower-name').textContent = active ? 'Your turn' : 'You'
    $('lower-seat').setAttribute('aria-current', String(active))
    $('upper-seat').setAttribute('aria-current', String(busy && !done))
    $('upper-gain').textContent =
      turn >= 2 ? '+' + log[turn - (turn % 2 ? 2 : 1)].total : ''
    $('lower-gain').textContent = value
      ? '+' + value.total
      : turn
        ? '+' + log[turn - (turn % 2 ? 1 : 2)].total
        : ''
    $('upper-rack').innerHTML =
      [...racks[1]].map((letter) => stone(letter)).join('') +
      '<span></span>'.repeat(7 - racks[1].length)
    const owners = new Map()
    log.forEach((entry, i) =>
      entry.fresh.forEach((_, pos) =>
        owners.set(pos, i % 2 ? 'theirs' : 'mine'),
      ),
    )
    for (const [p, cell] of cells.entries()) {
      const fixed = board.get(p)
      const tile = slots.indexOf(p)
      const loose = tile !== -1 ? racks[0][tile] : ''
      const letter = fixed || loose
      const bonus = premium.get(p)
      const mark = marks.indexOf(p)
      const invalid = misplaced?.has(p)
      if (bonus) cell.dataset.bonus = bonus
      cell.className = [
        fixed ? 'locked' : loose && active ? 'loose' : bonus ? 'bonus' : '',
        invalid ? 'misplaced' : '',
        owners.get(p) || '',
        selected === p ? 'chosen' : '',
        (details || last)?.fresh.has(p) ? 'recent' : '',
        mark >= 0 ? 'marked' : '',
      ].join(' ')
      cell.innerHTML = letter ? stone(letter, p) : bonus || ''
      const label = p < tray ? nameOf(p) : 'Rack ' + (p - tray + 1)
      cell.setAttribute(
        'aria-label',
        [
          label,
          letter
            ? letter + ' ' + valueAt(p, letter) + ' points'
            : bonus || 'empty',
          fixed ? 'fixed' : '',
          invalid ? 'invalid placement' : '',
          mark >= 0 ? 'marked' : '',
        ]
          .filter(Boolean)
          .join(', '),
      )
      cell.disabled = !active
    }
    $('tile-count').textContent = game.bag.length + ' in bag'
    const rowCount = done
      ? turn
      : Math.min(game.endAt, Math.max(turn + 1, moves.length))
    if (plays.children.length !== rowCount) {
      plays.innerHTML = seq(
        rowCount,
        (i) => `<button type="button" data-move="${i}">
        <span>${i + 1}</span><b></b><span>–</span></button>`,
      )
    }
    for (const [i, row] of [...plays.children].entries()) {
      row.disabled = i >= turn || busy
      row.classList.toggle('current', i === (reviewing ?? turn))
      row.querySelector('b').textContent =
        log[i]?.word ?? (i % 2 ? 'Sarah' : 'You')
      row.lastElementChild.textContent = log[i] ? '+' + log[i].total : '–'
    }
    if (reviewing === null) plays.scrollTop = plays.scrollHeight
    const info = $('word-info')
    if (details) {
      const parts = details.words.map((w) => w.word + ' ' + w.value)
      if (details.fresh.size === 7) parts.push('Sweep 40')
      const definition =
        moves.find((m) => m.word === details.word)?.definition ?? ''
      info.innerHTML = `<strong>${details.word}</strong> ${definition}<div>${parts.join(' · ')}</div>`
    } else
      info.textContent = done
        ? 'Final score'
        : busy
          ? 'Sarah’s turn'
          : !game.bag.length
            ? 'Your last turn'
            : `Turn ${turn / 2 + 1}`

    $('mix').disabled = !active || slots.length - placed.size < 2
    $('recall').disabled = !active || !placed.size
    $('undo-tile').disabled = !active || !undo.length
    $('play-word').disabled = !active || !placed.size
    $('play-word').textContent = value ? 'Play · ' + value.total : 'Play'
    $('pass-turn').hidden = done
    $('pass-turn').disabled = busy
    $('rematch').disabled = busy
    $('rematch').hidden = won()
    table.classList.toggle('complete', done)
    const status = $('table-msg')
    if (won()) {
      status.textContent = 'You won by ' + (scores[0] - scores[1]) + '.'
      if (!progress.done) finishPuzzle()
    } else if (done && scores[0] > scores[1])
      status.textContent =
        'Sarah wins on the marked squares. Try the same draw again.'
    else if (done)
      status.textContent =
        (scores[0] === scores[1]
          ? 'Tied on points. Sarah wins the tiebreak.'
          : 'Sarah wins by ' + (scores[1] - scores[0]) + '.') +
        ' Try the same draw again.'
    else if (busy) status.textContent = 'Sarah is playing…'
    else if (value)
      status.textContent =
        value.words.map((w) => w.word + ' ' + w.value).join(' · ') +
        (placed.size === 7 ? ' · Sweep 40' : '')
    else if (placed.size) status.textContent = ''
    else
      status.textContent = last
        ? last === pass
          ? 'Sarah passed.'
          : `Sarah played ${last.word} (+${last.total}).`
        : ''
  }

  function change(next, remember = true) {
    if (remember) {
      undo.push(slots)
      if (undo.length > 60) undo.shift()
    }
    slots = next
    selected = reviewing = null
    save()
    draw()
  }

  const movable = (p) => !finished(game) && !busy && slots.includes(p)
  const target = (p) =>
    Number.isInteger(p) && p >= 0 && p < tray + 7 && !game.board.has(p)
  function tap(p) {
    if (!target(p) || busy || finished(game)) return
    if (selected === p) {
      if (p < tray && movable(p))
        return change(
          relocate(
            slots,
            p,
            homeSlots().find((n) => !slots.includes(n)),
          ),
        )
      selected = null
    } else if (selected !== null && movable(selected)) {
      return change(relocate(slots, selected, p))
    } else if (selected !== null && selected < tray && movable(p)) {
      return change(relocate(slots, p, selected))
    } else selected = p
    reviewing = null
    draw()
  }

  function zoom(on) {
    view.classList.toggle('zoomed', on)
    $('magnify').setAttribute('aria-pressed', String(on))
    if (on) {
      view.scrollLeft = (view.scrollWidth - view.clientWidth) / 2
      view.scrollTop = (view.scrollHeight - view.clientHeight) / 2
    }
  }

  async function play(skip = false) {
    if (busy || finished(game)) return
    const message = $('table-msg')
    const move = skip ? pass : score(game.board, draft())
    if (!move) {
      message.textContent =
        'Placed tiles should be connected to an existing tile on the board.'
      return
    }
    busy = true
    table.inert = true
    message.textContent = 'Checking…'
    try {
      for (const { word } of move.words) {
        if (!(await valid(word))) {
          message.textContent = 'Word invalid.'
          return
        }
      }
      if (!table.isConnected) return
      zoom(false)
      selected = reviewing = null
      undo.length = 0
      commit(game, move)
      turn++
      slots = homeSlots().slice(0, game.racks[0].length)
      if (finished(game)) save()
      else {
        draw()
        const reply = opponent(game)
        commit(game, reply)
        save()
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
          await animateReply(reply, cells)
        turn++
      }
    } catch (err) {
      if (game.log.length === turn && turn % 2 === 0) {
        message.textContent =
          'Dictionary unavailable. Your tiles are still here. Try again.'
        return
      }
      throw err
    } finally {
      table.inert = false
      busy = false
    }
    if (table.isConnected) draw()
  }

  function setup() {
    table = $('word-table')
    view = $('board-view')
    cells = [...table.querySelectorAll('[data-pos]')]
    plays = table.querySelector('.plays')
    plays.onclick = (event) => {
      const row = event.target.closest('[data-move]')
      if (!row || row.disabled) return
      const i = Number(row.dataset.move)
      reviewing = reviewing === i ? null : i
      selected = null
      draw()
    }
    $('mix').onclick = () => {
      const next = slots.slice()
      const remaining = homeSlots().filter((p) => slots.includes(p))
      for (let i = remaining.length - 1; i > 0; i--) {
        const a = slots.indexOf(remaining[i]),
          b = slots.indexOf(remaining[Math.floor(Math.random() * (i + 1))])
        ;[next[a], next[b]] = [next[b], next[a]]
      }
      change(next)
    }
    $('recall').onclick = () => {
      const gaps = homeSlots().filter((p) => !slots.includes(p))
      change(slots.map((p) => (p < tray ? gaps.shift() : p)))
    }
    $('undo-tile').onclick = () => {
      if (undo.length) change(undo.pop(), false)
    }
    $('play-word').onclick = () => play()
    $('pass-turn').onclick = () => play(true)
    $('rematch').onclick = () => {
      if (
        !finished(game) &&
        (turn || draft().size) &&
        !confirm('Start again with the same draw?')
      )
        return
      game = startGame()
      turn = 0
      undo.length = 0
      selected = reviewing = null
      slots = homeSlots().slice(0, game.racks[0].length)
      zoom(false)
      save()
      draw()
    }
    $('table-check').onsubmit = async (e) => {
      e.preventDefault()
      const result = $('lookup-result')
      const word = e.currentTarget.querySelector('input').value.toUpperCase()
      result.textContent = 'Checking…'
      try {
        result.textContent =
          word + ((await valid(word)) ? ' is playable.' : ' isn’t playable.')
      } catch {
        result.textContent = 'Dictionary unavailable. Try again.'
      }
    }
    $('magnify').onclick = () => zoom(!view.classList.contains('zoomed'))
    bindMovement(table, view, cells, {
      tap,
      movable,
      target,
      move: (a, b) => change(relocate(slots, a, b)),
    })
    let direction = 1
    table.onkeydown = (e) => {
      if (busy || finished(game) || e.altKey || e.metaKey || e.ctrlKey) return
      if (e.key === 'Escape') {
        selected = null
        reviewing = null
        draw()
        return
      }
      const p = Number(e.target.dataset.pos)
      if (!Number.isInteger(p)) return
      if (e.key === 'Backspace') {
        e.preventDefault()
        $('undo-tile').click()
        return
      }
      if (p >= tray) return
      const step = {
        ArrowDown: size,
        ArrowUp: -size,
        ArrowLeft: -1,
        ArrowRight: 1,
      }[e.key]
      if (step) {
        e.preventDefault()
        direction = Math.abs(step)
        if (cells[p + step] && p + step < tray) cells[p + step].focus()
      } else if (/^[a-z]$/i.test(e.key) && target(p)) {
        const i = [...game.racks[0]].findIndex(
          (ch, i) => ch === e.key.toUpperCase() && slots[i] >= tray,
        )
        if (i < 0) return
        change(relocate(slots, slots[i], p))
        let next = p + direction
        while (next < tray && !target(next)) next += direction
        if (next < tray) cells[next].focus()
      }
    }
    draw()
  }
  return {
    intro: "I've studied a bit in advance. Let's run it back :)",
    work,
    setup,
    verify: won,
  }
}

// Animate the actual rack pieces, keeping duplicate letters distinct.
function animateReply(reply, cells) {
  if (!reply.fresh.size) return
  const available = [...$('upper-rack').children]
  const flights = [...reply.fresh].map(([pos, ch], i) => {
    const index = available.findIndex((el) => el.firstChild?.textContent === ch)
    const [piece] = available.splice(index, 1)
    const from = piece.getBoundingClientRect(),
      to = cells[pos].getBoundingClientRect()
    const x = to.left + to.width / 2 - from.left - from.width / 2
    const y = to.top + to.height / 2 - from.top - from.height / 2
    const scale = to.width / from.width
    piece.style.zIndex = 2
    return piece.animate(
      [
        { transform: 'none' },
        {
          transform: `translate(${x * 0.35}px,${y * 0.35 - 18}px) scale(1.04)`,
        },
        {
          transform: `translate(${x}px,${y}px) scale(${scale})`,
        },
      ],
      {
        duration: 640,
        delay: 350 + i * 170,
        easing: 'ease-in-out',
        fill: 'forwards',
      },
    ).finished
  })
  return Promise.allSettled(flights)
}

function bindMovement(table, view, cells, { tap, movable, target, move }) {
  let drag,
    skipClick = false
  const pos = (el) => {
    const button = el?.closest('[data-pos]')
    return button && table.contains(button) ? Number(button.dataset.pos) : null
  }
  table.addEventListener('click', (e) => {
    const p = pos(e.target)
    if (p !== null && !(skipClick && e.detail)) tap(p)
  })
  table.addEventListener('pointerdown', (e) => {
    skipClick = false
    const from = pos(e.target)
    if (!e.isPrimary || e.button !== 0 || !movable(from)) return
    const source = cells[from]
    source.setPointerCapture(e.pointerId)
    drag = { from, source, id: e.pointerId, x: e.clientX, y: e.clientY }
  })
  function update(e) {
    const { clientX: x, clientY: y } = e
    if (!drag.ghost) {
      if (Math.hypot(x - drag.x, y - drag.y) < 5) return
      skipClick = true
      drag.source.classList.add('lifted')
      drag.ghost = drag.source.firstElementChild.cloneNode(true)
      drag.ghost.classList.add('flying')
      const width = drag.source.getBoundingClientRect().width
      drag.ghost.style.width = width * 1.05 + 'px'
      drag.ghost.style.fontSize = width * 0.58 + 'px'
      drag.ghost.setAttribute('aria-hidden', 'true')
      table.append(drag.ghost)
    }
    const lift = e.pointerType === 'touch' ? 44 : 0
    drag.ghost.style.transform = `translate(${x}px,${y - lift}px) translate(-50%,-50%)`
    const over = document.elementFromPoint(x, y)
    let to = pos(over)
    if (to === null && over?.closest('#word-board')) {
      const box = $('word-board').getBoundingClientRect()
      to =
        Math.floor(((y - box.top) * size) / box.height) * size +
        Math.floor(((x - box.left) * size) / box.width)
    }
    if (to === null && over?.closest('#lower-rack')) {
      const slot = cells.slice(tray).find((cell) => !movable(+cell.dataset.pos))
      if (slot) to = +slot.dataset.pos
    }
    cells[drag.to]?.classList.remove('drop')
    drag.to = target(to) ? to : null
    cells[drag.to]?.classList.add('drop')
  }
  table.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) return
    update(e)
    if (!drag.ghost || !view.classList.contains('zoomed')) return
    const rect = view.getBoundingClientRect()
    if (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    )
      return
    const nudge = (lo, hi, v) => (v - lo < 20 ? -8 : hi - v < 20 ? 8 : 0)
    view.scrollBy(
      nudge(rect.left, rect.right, e.clientX),
      nudge(rect.top, rect.bottom, e.clientY),
    )
  })
  function end(e) {
    if (drag?.id !== e.pointerId) return
    if (e.type === 'pointerup') update(e)
    const { source, from, to, ghost } = drag
    drag = null
    source.classList.remove('lifted')
    cells[to]?.classList.remove('drop')
    ghost?.remove()
    if (e.type === 'pointerup' && ghost && to !== null && from !== to)
      move(from, to)
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    table.addEventListener(type, end)
}
