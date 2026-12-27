import { $, clean, seq } from '../ui.js'

const entries = [
  ['RACISM', 'Unleashed double standards'],
  ['MEW', 'Hold your tongue (save face)'],
  ['MANCHOT', 'Epic witness to a cold one'],
  ['CRAZY HORSE', 'Not a stable showing'],
  ['HEDGEHOG', 'He\'s "happy to see you"'],
  ['NAE THERE NOO', 'Highland stock reports?'],
  ['LOOK UP', 'Directions for those searching fertility'],
  ['CARTI', 'Who records under your pinball title?'],
]
// Keep the shuffled clues in the same places when a solver returns.
const clueOrder = [3, 5, 0, 6, 2, 7, 4, 1]
const columns = 7
const path = [
  0, 7, 14, 15, 16, 23, 24, 17, 10, 9, 8, 1, 2, 3, 4, 11, 12, 5, 6, 13, 20, 27,
  26, 19, 18, 25, 32, 31, 38, 39, 40, 33, 34, 41, 48, 47, 46, 53, 54, 55, 62,
  61, 60, 59, 58, 57, 56, 49, 42, 35, 28, 21, 22, 29, 30, 37, 36, 43, 50, 51,
  52, 45, 44,
]
const row = (i) => Math.floor(i / columns)
const adjacent = (a, b) =>
  Math.abs((a % columns) - (b % columns)) + Math.abs(row(a) - row(b)) === 1

// Fast swipes can skip a few samples. Fill straight runs, but never guess a
// turn or cut through an older part of the walk. Retracing a step undoes it.
export function traceWalk(route, cell) {
  const from = route.at(-1)
  if (
    !Number.isInteger(cell) ||
    cell < 0 ||
    cell >= path.length ||
    cell === from
  )
    return
  if (from == null) {
    route.push(cell)
    return
  }
  if (row(from) !== row(cell) && from % columns !== cell % columns) return
  const step = Math.sign(cell - from) * (row(from) === row(cell) ? 1 : columns)
  while (route.at(-1) !== cell) {
    const next = route.at(-1) + step
    if (next === route.at(-2)) route.pop()
    else if (route.includes(next)) break
    else route.push(next)
  }
}

export default function happyWanderers({
  app,
  progress,
  header,
  save,
  finishPuzzle,
  answer,
  preview,
}) {
  const letters = entries
    .map(([word], i) => clean(word + (answer[i] ?? '')))
    .join('')
    .replace(/[AEIOU]/g, '✦')
  const grid = []
  path.forEach((cell, i) => {
    grid[cell] = letters[i]
  })
  // Migrate older wins once. A replay can have any route, including an empty one.
  if (progress.done && !progress.walked) {
    progress.walked = true
    progress.route = [...path]
  }
  if (preview) progress.route = [...path]
  const route = (progress.route ??= [])
  const correct = () =>
    route.length === path.length && route.every((cell, i) => cell === path[i])
  let timer

  app.innerHTML = header()
  app.append($('wanderers-board').content.cloneNode(true))
  $('wanderer-clues').innerHTML = clueOrder
    .map((i) => `<li>${entries[i][1]}</li>`)
    .join('')
  const city = $('city')
  const undo = $('undoWalk')
  const reset = $('restartWalk')
  const trace = $('show-path')
  const check = $('check')
  const status = $('walk-status')
  const butterfly = $('walk-butterfly')
  const dialog = $('walk-question')
  const input = $('walk-answer')
  const message = $('walk-message')
  city.innerHTML = seq(
    grid.length,
    (i) => `<button data-cell="${i}" tabindex="-1"></button>`,
  )
  let cursor = city.children[route.at(-1)] ?? city.firstElementChild
  cursor.tabIndex = 0
  city.addEventListener('focusin', ({ target }) => {
    cursor.tabIndex = -1
    cursor = target
    cursor.tabIndex = 0
  })
  const arrows = {
    ArrowLeft: -1,
    ArrowRight: 1,
    ArrowUp: -columns,
    ArrowDown: columns,
  }
  city.onkeydown = (event) => {
    const offset = arrows[event.key]
    if (!offset) return
    event.preventDefault()
    const cell = Number(cursor.dataset.cell)
    const next = cell + offset
    if (adjacent(cell, next)) city.children[next]?.focus()
  }

  function draw() {
    for (const b of city.children) {
      const i = Number(b.dataset.cell)
      const j = route.indexOf(i)
      const letter = grid[i] === '✦' ? 'vowel' : grid[i]
      const step = j >= 0 ? `, step ${j + 1}` : ''
      b.setAttribute(
        'aria-label',
        `Row ${row(i) + 1} column ${(i % columns) + 1} ${letter}${step}`,
      )
      b.setAttribute('aria-pressed', String(j >= 0))
      b.disabled = false
      b.innerHTML = grid[i] + (j >= 0 ? `<i>${j + 1}</i>` : '')
      b.className = grid[i] === '✦' ? 'lamp' : ''
      if (j < 0) continue
      if (progress.walked) b.classList.add('lit')
      if (j === route.length - 1) b.classList.add('last')
      else {
        const next = route[j + 1]
        const angle = Math.atan2(
          row(next) - row(i),
          (next % columns) - (i % columns),
        )
        b.style.setProperty('--heading', `${angle}rad`)
        b.classList.add('used')
      }
    }
    $('trail').textContent = route.map((i) => grid[i]).join('') || '…'
    $('steps').textContent = `${route.length} / ${grid.length}`
    undo.disabled = reset.disabled = !route.length
    check.hidden = Boolean(progress.walked)
    butterfly.hidden = !progress.walked
    status.textContent = ''
  }

  function move(length, cell) {
    route.length = length
    if (cell != null) route.push(cell)
    draw()
    save()
  }
  let drag = null
  let dragged = false
  city.onpointerdown = (event) => {
    const b = event.target.closest('button')
    if (!b || b.disabled || drag || !event.isPrimary || event.button !== 0)
      return
    dragged = false
    const cell = Number(b.dataset.cell)
    const last = route.at(-1)
    if (
      last != null &&
      cell !== last &&
      (route.includes(cell) || !adjacent(last, cell))
    )
      return
    drag = {
      id: event.pointerId,
      cell,
      before: route.slice(),
      bounds: city.getBoundingClientRect(),
    }
    b.setPointerCapture(event.pointerId)
  }
  function follow({ clientX, clientY }) {
    const { left, top, width, height } = drag.bounds
    const x = Math.floor(((clientX - left) * columns) / width)
    const y = Math.floor(((clientY - top) * grid.length) / (height * columns))
    if (x < 0 || x >= columns || y < 0 || y * columns >= grid.length) return
    const cell = y * columns + x
    if (cell === drag.cell) return
    if (!dragged) {
      dragged = true
      city.classList.add('dragging')
      traceWalk(route, drag.cell)
    }
    drag.cell = cell
    traceWalk(route, cell)
  }
  city.onpointermove = (event) => {
    if (event.pointerId !== drag?.id) return
    const last = route.at(-1)
    for (const sample of event.getCoalescedEvents?.() ?? []) follow(sample)
    follow(event)
    if (route.at(-1) !== last) draw()
  }
  function endDrag(event) {
    if (event.pointerId !== drag?.id) return
    const released = event.type === 'pointerup'
    if (released) follow(event)
    if (dragged) {
      city.classList.remove('dragging')
      if (released) save()
      else route.splice(0, route.length, ...drag.before)
      draw()
    }
    drag = null
  }
  city.onpointerup = city.onpointercancel = city.onlostpointercapture = endDrag
  city.onclick = (event) => {
    // Pointer capture sends a click to the starting button even after a drag.
    if (dragged && event.detail) return
    const b = event.target.closest('button')
    if (!b || b.disabled) return
    const cell = Number(b.dataset.cell)
    const j = route.indexOf(cell)
    if (j >= 0) move(cell === route.at(-1) ? j : j + 1)
    else if (!route.length || adjacent(route.at(-1), cell))
      move(route.length, cell)
    else status.textContent = 'Take one step up, down, left or right.'
  }
  undo.onclick = () => move(route.length - 1)
  reset.onclick = () => move(0)
  trace.onchange = () => city.classList.toggle('traced', trace.checked)

  function openQuestion() {
    message.textContent = ''
    const solved = progress.done
    dialog.onclose = () => {
      const target =
        !solved && progress.done ? app.querySelector('nav a') : butterfly
      target?.focus({ preventScroll: true })
    }
    dialog.showModal()
  }
  butterfly.onclick = openQuestion
  $('close-walk').onclick = () => dialog.close()
  dialog.onclick = (event) => {
    if (event.target === dialog) dialog.close()
  }
  input.placeholder = '·'.repeat(answer.length)
  input.value = progress.guess ?? ''
  input.oninput = () => {
    message.textContent = ''
    progress.guess = input.value
    save()
  }
  function showAnswer() {
    $('actions').hidden = true
    $('walk-solved').textContent = answer
    $('walk-solved').hidden = false
  }
  $('actions').onsubmit = (event) => {
    event.preventDefault()
    if (!progress.walked || !dialog.open) return
    if (clean(input.value) !== clean(answer)) {
      message.textContent = 'Try reading the path another way.'
      input.select()
      return
    }
    dialog.close()
    finishPuzzle()
    showAnswer()
  }

  function lockForReveal() {
    for (const b of city.children) b.disabled = true
    undo.disabled = reset.disabled = check.disabled = true
  }
  function arrive() {
    draw()
    openQuestion()
  }
  function light(i) {
    city.children[route[i]].classList.add('lit')
    if (i + 1 < route.length) timer = setTimeout(() => light(i + 1), 42)
    else timer = setTimeout(arrive, 360)
  }
  function checkPath() {
    if (route.length < path.length) {
      status.textContent = 'Leave a footprint on every square.'
      return
    }
    if (!correct()) {
      status.textContent = 'We missed a stop. Check the itinerary.'
      return
    }
    progress.walked = true
    save()
    lockForReveal()
    status.textContent = ''
    city.scrollIntoView({ block: 'center', behavior: 'instant' })
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) arrive()
    else light(0)
  }
  check.onclick = checkPath
  draw()
  if (progress.done) showAnswer()
  if (preview) {
    // Show the completed walk in its playing colors before the reveal.
    lockForReveal()
    city.scrollIntoView({ block: 'center', behavior: 'instant' })
    timer = setTimeout(checkPath, 750)
  }
  return () => {
    clearTimeout(timer)
    dialog.onclose = null
    dialog.close()
  }
}
