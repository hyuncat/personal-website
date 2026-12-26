import { $ } from '../ui.js'
import {
  destinations,
  historyOf,
  holes,
  jump,
  replayLetters,
  x,
  y,
} from './solitaire.js'

const icon = (d) =>
  `<svg width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.9" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`

function table() {
  return `<div class="pin-table" id="pin-table" role="group" aria-label="Pinball table" aria-describedby="pin-help">
    ${holes.map((p) => `<button data-hole="${p}" style="--row:${y(p)};--col:${x(p)}"><i></i></button>`).join('')}
  </div>`
}

function paint(cells, board) {
  for (const cell of cells) {
    const p = +cell.dataset.hole
    const full = board.has(p)
    cell.classList.toggle('full', full)
    cell.setAttribute(
      'aria-label',
      `Row ${y(p) + 1}, column ${x(p) + 1}, ${full ? 'pinball' : 'empty'}`,
    )
  }
}

function animateJump(cell, [from, to], duration) {
  const { width, height } = cell.getBoundingClientRect()
  const dx = (x(to) - x(from)) * width
  const dy = (y(to) - y(from)) * height
  return cell.firstElementChild.animate(
    [
      { transform: 'none' },
      { transform: `translate(${dx / 2}px,${dy / 2}px) scale(1.18)` },
      { transform: `translate(${dx}px,${dy}px)` },
    ],
    { duration, easing: 'ease-in-out', fill: 'forwards' },
  )
}

export default function pinball({
  app,
  progress,
  header,
  save,
  finishPuzzle,
  word,
}) {
  const history = historyOf(progress.jumps)
  const moves =
    history.length > 1 ? progress.jumps.slice(0, history.length - 1) : []
  progress.jumps = moves
  const board = () => history.at(-1)
  const won = () => board().size === 1
  let selected = null
  let drag = null
  let dragged = false
  let timer
  let animation

  app.innerHTML = `${header()}
    <p id="actions" class="intro">Remove all balls from the board except for one.</p>
    <div class="pin-tools">
      <output id="pin-count"></output>
      <button class="quiet" id="pin-undo">${icon('M9 5L3 11L9 17M4 11H14C19 11 21 13 21 19')} Undo</button>
      <button id="pin-replay" hidden>${icon('M6 4l13 8-13 8z')} Replay</button>
      <button class="quiet" id="pin-restart">${icon('M3 4v6h6M3 10a9 9 0 1 1 .7 6')} Restart</button>
    </div>
    ${table()}
    <span id="pin-help" class="sr-only">Drag a ball or select it and then select its destination. Use the arrow keys to move and space to select. Escape cancels.</span>
    <span class="sr-only" role="status" id="pin-live"></span>`

  const field = $('pin-table')
  const front = app.querySelector('.hero .front')
  const cells = new Map(
    Array.from(field.children, (cell) => [+cell.dataset.hole, cell]),
  )
  const undo = $('pin-undo')
  const replay = $('pin-replay')
  const restart = $('pin-restart')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')

  function select(p) {
    selected = p
    const targets = p == null ? [] : destinations(board(), p)
    for (const [pos, cell] of cells) {
      cell.setAttribute('aria-pressed', String(pos === p))
      cell.classList.toggle('target', targets.includes(pos))
    }
    if (p != null)
      $('pin-live').textContent = targets.length
        ? 'Jump to ' + targets.map((to) => cells.get(to).ariaLabel).join(' or ')
        : 'No jump from here.'
  }

  function focusAt(p, focus = false) {
    for (const [pos, cell] of cells)
      cell.tabIndex = p === pos && !won() ? 0 : -1
    if (focus) (won() ? replay : cells.get(p)).focus({ preventScroll: true })
  }

  function draw(p, focus = false) {
    paint(field.children, board())
    select(null)
    const available = [...board()].find(
      (from) => destinations(board(), from).length,
    )
    $('pin-count').textContent = won()
      ? '1 ball'
      : available == null
        ? 'No jumps left'
        : `${board().size} balls`
    undo.disabled = !moves.length
    undo.hidden = won()
    replay.hidden = !won()
    field.inert = won()
    focusAt(p ?? available ?? [...board()][0], focus)
  }

  function move(from, to, focus = false) {
    const next = jump(board(), from, to)
    if (!next) return false
    moves.push([from, to])
    history.push(next)
    draw(to, focus)
    save()
    return true
  }

  function drop() {
    if (!drag) return
    const source = cells.get(drag.from)
    source.classList.remove('held', 'dragging')
    source.firstElementChild.style.translate = ''
    drag.target?.classList.remove('over')
    drag = null
  }

  function targetAt(e) {
    return document
      .elementFromPoint(e.clientX, e.clientY)
      ?.closest('[data-hole].target')
  }

  // Capture the pointer on the stationary socket. Only its ball follows
  // the finger, so the socket under the pointer remains the drop target.
  field.onpointerdown = (e) => {
    if (drag || !e.isPrimary || e.button !== 0 || won()) return
    dragged = false
    const cell = e.target.closest('[data-hole]')
    if (!cell) return
    const from = +cell.dataset.hole
    if (!board().has(from)) return
    drag = { from, id: e.pointerId, x: e.clientX, y: e.clientY }
    cell.classList.add('held')
    cell.setPointerCapture(e.pointerId)
  }
  field.onpointermove = (e) => {
    if (drag?.id !== e.pointerId) return
    const dx = e.clientX - drag.x
    const dy = e.clientY - drag.y
    const cell = cells.get(drag.from)
    if (!dragged) {
      if (Math.hypot(dx, dy) < 5) return
      dragged = true
      select(drag.from)
      cell.classList.add('dragging')
    }
    const target = targetAt(e)
    if (target !== drag.target) {
      drag.target?.classList.remove('over')
      drag.target = target
      target?.classList.add('over')
    }
    cell.firstElementChild.style.translate = `${dx}px ${dy}px`
  }
  field.onpointerup = (e) => {
    if (drag?.id !== e.pointerId) return
    const { from } = drag
    drop()
    if (!dragged) return
    const target = targetAt(e)
    if (!target || !move(from, +target.dataset.hole)) select(null)
  }
  field.onlostpointercapture = field.onpointercancel = (e) => {
    if (drag?.id !== e.pointerId) return
    drop()
    select(null)
  }
  field.onclick = (e) => {
    // A captured pointer also sends a click to its starting hole on release.
    if (dragged && e.detail) return
    const cell = e.target.closest('[data-hole]')
    if (!cell || won() || drag) return
    const p = +cell.dataset.hole
    if (board().has(p)) {
      select(selected === p ? null : p)
      focusAt(p)
    } else if (selected != null) move(selected, p, e.detail === 0)
  }
  field.onkeydown = (e) => {
    if (e.key === 'Escape') {
      drop()
      select(null)
      return
    }
    const step = { ArrowUp: -7, ArrowDown: 7, ArrowLeft: -1, ArrowRight: 1 }[
      e.key
    ]
    if (!step || drag) return
    e.preventDefault()
    const p = +e.target.dataset.hole
    if (cells.has(p + step) && Math.abs(x(p + step) - x(p)) <= 1)
      focusAt(p + step, true)
  }
  undo.onclick = () => {
    drop()
    if (!moves.length) return
    const [from] = moves.pop()
    history.pop()
    draw(from)
    save()
  }
  restart.onclick = () => {
    stopReplay()
    drop()
    // A fresh round can flip the tile again without erasing calendar credit.
    app.querySelector('.hero .reveal')?.replaceWith(front)
    moves.length = 0
    history.length = 1
    $('actions').hidden = false
    replay.disabled = false
    $('pin-live').textContent = ''
    draw()
    save()
  }

  // Wait for a visible frame between steps so a background tab won't
  // race through the reveal. Leaving the puzzle cancels the pending flip.
  function after(ms, next) {
    timer = setTimeout(() => {
      animation = requestAnimationFrame(next)
    }, ms)
  }
  function stopReplay() {
    clearTimeout(timer)
    cancelAnimationFrame(animation)
    for (const motion of field.getAnimations({ subtree: true })) motion.cancel()
    field.querySelector('.next')?.classList.remove('next')
    for (const letter of field.querySelectorAll('.pin-letter')) letter.remove()
  }

  function showReplay(animate) {
    stopReplay()
    const letters = replayLetters(moves, word)
    const counter = $('pin-count')
    const live = $('pin-live')
    const jumpDuration = 230
    $('actions').hidden = true
    live.textContent = ''
    replay.disabled = animate
    let revealed = 0

    function place({ hole, letter }) {
      const mark = document.createElement('b')
      mark.className = 'pin-letter'
      mark.textContent = letter
      cells.get(hole).append(mark)
      revealed++
      if (animate) {
        live.textContent = letter
        if (!reduced.matches)
          mark.animate(
            [
              { backgroundColor: 'var(--ivory)' },
              { backgroundColor: 'var(--leaf)' },
            ],
            { duration: jumpDuration },
          )
      }
    }

    function finish() {
      counter.textContent = `${moves.length} jumps`
      live.textContent = `${word}, ${word}.`
      if (animate)
        after(1200, () => {
          replay.disabled = false
          if (front.isConnected) finishPuzzle()
        })
    }

    function step(index) {
      const move = moves[index]
      const source = cells.get(move[0])
      source.classList.add('next')
      const motion = reduced.matches
        ? null
        : animateJump(source, move, jumpDuration)
      after(jumpDuration, () => {
        motion?.cancel()
        source.classList.remove('next')
        paint(field.children, history[index + 1])
        if (letters[revealed]?.index === index) place(letters[revealed])
        counter.textContent = `${index + 1} / ${moves.length}`
        if (index + 1 === moves.length) finish()
        else after(65, () => step(index + 1))
      })
    }

    if (!animate) {
      letters.forEach(place)
      finish()
      return
    }
    paint(field.children, history[0])
    counter.textContent = `0 / ${moves.length}`
    const bottom = field.getBoundingClientRect().bottom + window.scrollY
    window.scrollTo(0, Math.max(0, bottom + 12 - window.innerHeight))
    after(400, () => step(0))
  }

  replay.onclick = () => showReplay(true)
  draw()
  if (progress.done && won()) showReplay(false)
  return stopReplay
}
