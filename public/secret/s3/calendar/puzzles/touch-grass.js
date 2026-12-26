import { $ } from '../ui.js'

export default function touchGrass({
  app,
  progress,
  header,
  save,
  finishPuzzle,
}) {
  // All layers use the same 547 × 680 artboard. Each position is row * 8 + column.
  // The two extra columns keep horizontal moves from wrapping around the board.
  const layers = [
    'yard',
    'floor',
    'desk',
    'sofa',
    'kitchen',
    'bathroom',
    'jeff',
    'boxes',
  ]
  const left = 71,
    top = 76,
    dx = 66,
    dy = 65.5
  const start = [2, 25, 27, 33, 35, 50]
  const pieces = [
    { name: 'Jeff', layer: 7, cells: [0, 1, 8, 9], outline: 'M0 0H2V2H0Z' },
    { name: 'Sofa', layer: 4, cells: [0, 1, 9], outline: 'M0 0H2V2H1V1H0Z' },
    {
      name: 'Bathroom',
      layer: 6,
      cells: [0, 1, 8],
      outline: 'M0 0H2V1H1V2H0Z',
    },
    { name: 'Kitchen', layer: 5, cells: [0, 8, 9], outline: 'M0 0H1V1H2V2H0Z' },
    { name: 'Desk', layer: 3, cells: [1, 8, 9], outline: 'M1 0H2V2H0V1H1Z' },
    { name: 'Boxes', layer: 8, cells: [0, 1], outline: 'M0 0H2V1H0Z' },
  ]
  const x = (p) => p % 8,
    y = (p) => Math.floor(p / 8)
  const legalCell = (p) =>
    p >= 0 &&
    p < 64 &&
    x(p) < 6 &&
    ((x(p) >= 2 && x(p) <= 3) ||
      y(p) === 2 ||
      y(p) === 3 ||
      ((y(p) === 4 || y(p) === 5) && x(p) >= 1 && x(p) <= 4))
  const image = (layer, offsetX = 0, offsetY = 0) =>
    `<image href="/secret/s3/calendar/art/${layers[layer - 1]}.png" x="${-offsetX}" y="${-offsetY}" width="547" height="680" pointer-events="none" aria-hidden="true"/>`
  // Draw just outside the original alpha mask. The logical tiles below
  // are transparent so you can also grab the narrow bits of a piece.
  const outline = (
    id,
    radius,
    alpha,
  ) => `<filter id="${id}" filterUnits="userSpaceOnUse" x="-10" y="-10" width="152" height="152" color-interpolation-filters="sRGB">
  <feMorphology in="SourceAlpha" operator="dilate" radius="${radius}" result="edge"/>
  <feFlood flood-color="#fffae6" flood-opacity="${alpha}" result="cream"/>
  <feComposite in="cream" in2="edge" operator="in" result="trim"/>
  <feMerge><feMergeNode in="trim"/><feMergeNode in="SourceGraphic"/></feMerge>
 </filter>`
  const group = (piece, i) => {
    const px = left + dx * x(start[i]),
      py = top + dy * y(start[i])
    return `<g class="room-piece" role="button" tabindex="0" aria-label="${piece.name}" aria-describedby="room-help" data-piece="${i}" transform="translate(${px} ${py})">
    <g class="cutout">${image(piece.layer, px, py)}</g>
    <path class="footprint" d="${piece.outline}" transform="scale(${dx} ${dy})" vector-effect="non-scaling-stroke"/>
    ${i === 0 ? '<rect class="jeff-bounds" width="132" height="131" rx="9" fill="none" pointer-events="none" vector-effect="non-scaling-stroke"/>' : ''}
  </g>`
  }
  const icon = (d) =>
    `<svg width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.9" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`
  app.innerHTML = `${header()}
  <div class="yard-wrap">
   <div class="room-tools">
    <div class="move-count"><span class="tag">Moves</span> <output id="moves" aria-label="Moves">0</output></div>
    <button class="quiet" id="undoMove">${icon('M9 5L3 11L9 17M4 11H14C19 11 21 13 21 19')} Undo</button>
    <button class="quiet" id="restartRoom">${icon('M3 4v6h6M3 10a9 9 0 1 1 .7 6')} Restart</button>
   </div>
   <svg id="yard" viewBox="0 0 547 680" aria-label="Touch grass. Slide the rooms and boxes to get Jeff to the flowers." role="group">
    ${image(1)}${image(2)}
    <defs>${outline('rim', 1.8, 0.78)}${outline('lit-rim', 3.6, 1)}</defs>
    ${pieces.map(group).join('')}
   </svg>
   <div class="room-help sub center key-help" id="room-help">Use arrow keys to slide a focused piece. Press Space to pick up or drop.</div>
   <span id="room-live" class="key-help" aria-live="polite"></span>
  </div>`
  const yard = $('yard'),
    nodes = [...yard.querySelectorAll('.room-piece')]
  const moves = (progress.moves ??= [])
  const here = () => moves.at(-1) || start
  const won = () => here()[0] === 50
  let drag = null
  function place(i, pos, fx = 0, fy = 0) {
    nodes[i].setAttribute(
      'transform',
      `translate(${left + dx * (x(pos) + fx)} ${top + dy * (y(pos) + fy)})`,
    )
  }
  function update() {
    const finished = won()
    nodes.forEach((node, i) => {
      place(i, here()[i])
      node.setAttribute(
        'aria-label',
        `${pieces[i].name}, row ${1 + y(here()[i])}, column ${1 + x(here()[i])}`,
      )
      node.setAttribute('tabindex', finished ? '-1' : '0')
      node.setAttribute('aria-disabled', String(finished))
      node.classList.remove('held')
    })
    yard.classList.toggle('reached', finished)
    $('moves').textContent = moves.length
    $('undoMove').disabled = !moves.length
    $('undoMove').hidden = finished
    $('room-help').hidden = finished
    if (finished) {
      $('room-live').textContent =
        'Puzzle solved in ' + moves.length + ' moves.'
      finishPuzzle()
    }
  }
  function begin(i, id) {
    if (drag || won()) return
    const occupied = new Set()
    for (const [j, pos] of here().entries())
      if (i !== j) {
        for (const d of pieces[j].cells) occupied.add(pos + d)
      }
    const fits = (pos) =>
      pieces[i].cells.every((d) => legalCell(pos + d) && !occupied.has(pos + d))
    drag = { i, id, pos: here()[i], fits }
    nodes[i].classList.add('held')
  }
  function finish(keep) {
    if (!drag) return
    const { i, id, pos } = drag
    drag = null
    if (id != null && yard.hasPointerCapture(id)) yard.releasePointerCapture(id)
    if (keep && pos !== here()[i]) {
      const next = here().slice()
      next[i] = pos
      moves.push(next)
      save()
    }
    update()
  }
  // Follow the pointer through adjacent legal cells. Stay on the wall when
  // the pointer strays across it, and allow a turn without lifting the piece.
  function follow(e) {
    if (!drag || drag.id !== e.pointerId) return
    const { i, fits } = drag
    const tx = x(here()[i]) + (e.clientX - drag.x) / drag.w
    const ty = y(here()[i]) + (e.clientY - drag.y) / drag.h
    let fx = 0,
      fy = 0
    for (let n = 0; n < 16; n++) {
      const a = tx - x(drag.pos),
        b = ty - y(drag.pos)
      const horiz = [Math.sign(a), a, 0],
        vert = [Math.sign(b) * 8, 0, b]
      const options = Math.abs(a) >= Math.abs(b) ? [horiz, vert] : [vert, horiz]
      const step = options.find(([off]) => off !== 0 && fits(drag.pos + off))
      if (!step) break
      if (Math.max(Math.abs(step[1]), Math.abs(step[2])) <= 0.5) {
        fx = step[1]
        fy = step[2]
        break
      }
      drag.pos += step[0]
    }
    place(i, drag.pos, fx, fy)
  }
  yard.onpointerdown = (e) => {
    const node = e.target.closest('[data-piece]')
    if (!node || e.button !== 0 || !e.isPrimary || won()) return
    if (drag && drag.id == null) finish(true)
    if (drag || won()) return
    e.preventDefault()
    node.focus({ preventScroll: true })
    const bounds = yard.getBoundingClientRect()
    begin(+node.dataset.piece, e.pointerId)
    Object.assign(drag, {
      x: e.clientX,
      y: e.clientY,
      w: (dx * bounds.width) / 547,
      h: (dy * bounds.height) / 680,
    })
    yard.setPointerCapture(e.pointerId)
  }
  yard.onpointermove = (e) => {
    if (!drag || drag.id !== e.pointerId) return
    const events = e.getCoalescedEvents?.() || []
    for (const sample of events) follow(sample)
    follow(e)
  }
  yard.onpointerup = (e) => {
    if (drag && drag.id === e.pointerId) {
      follow(e)
      finish(true)
    }
  }
  yard.onpointercancel = yard.onlostpointercapture = (e) => {
    if (drag && drag.id === e.pointerId) finish(false)
  }
  const arrows = { ArrowLeft: -1, ArrowUp: -8, ArrowRight: 1, ArrowDown: 8 }
  yard.onkeydown = (e) => {
    if (e.key === 'Escape') {
      finish(false)
      return
    }
    if (won() || drag?.id != null || !e.target.matches('[data-piece]')) return
    const i = +e.target.dataset.piece
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault()
      if (!e.repeat) {
        if (drag) finish(true)
        else begin(i, null)
      }
      return
    }
    const step = arrows[e.key]
    if (!step) return
    e.preventDefault()
    const oneStep = !drag
    if (oneStep) begin(i, null)
    if (drag.fits(drag.pos + step)) {
      drag.pos += step
      place(i, drag.pos)
      $('room-live').textContent =
        pieces[i].name +
        ' at row ' +
        (1 + y(drag.pos)) +
        ', column ' +
        (1 + x(drag.pos))
    } else $('room-live').textContent = 'Blocked.'
    if (oneStep) finish(true)
  }
  yard.onfocusout = () => {
    if (drag && drag.id === null) finish(true)
  }
  $('undoMove').onclick = () => {
    finish(false)
    moves.pop()
    save()
    update()
  }
  $('restartRoom').onclick = () => {
    finish(false)
    moves.length = 0
    save()
    update()
  }
  update()
}
