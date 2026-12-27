import { $ } from '../ui.js'
import { followSlide } from './sliding-blocks.js'

// Each position is row * 8 + column. The two extra columns prevent wrapping.
export const start = [2, 25, 27, 33, 35, 50]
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
const freeJeff = { cells: [0, 8], outline: 'M0 0H1V2H0Z' }
const x = (p) => p % 8,
  y = (p) => Math.floor(p / 8)
// The 2×2 lawn starts at 50. At 42 Jeff is still halfway inside.
export const outside = (positions) => positions[0] === 50
const legalCell = (p) =>
  p >= 0 &&
  p < 64 &&
  x(p) < 6 &&
  ((x(p) >= 2 && x(p) <= 3) ||
    y(p) === 2 ||
    y(p) === 3 ||
    ((y(p) === 4 || y(p) === 5) && x(p) >= 1 && x(p) <= 4))

export function slide(positions, i, free = false) {
  const cells = (j) => (free && j === 0 ? freeJeff : pieces[j]).cells
  const occupied = new Set()
  for (const [j, pos] of positions.entries())
    if (i !== j) {
      for (const d of cells(j)) occupied.add(pos + d)
    }
  const canStep = (from, to) =>
    Math.abs(x(to) - x(from)) + Math.abs(y(to) - y(from)) === 1 &&
    cells(i).every((d) => legalCell(to + d) && !occupied.has(to + d))
  return { canStep }
}

export default function touchGrass({
  app,
  progress,
  header,
  save,
  finishPuzzle,
}) {
  // All layers use the same 547 × 680 artboard.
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
  // Wipe the actual dashed hover outline, following its rounded corners.
  const box =
    'width="132" height="131" rx="9" fill="none" pointer-events="none"'
  const boundary = `
    <mask id="jeff-mask" maskUnits="userSpaceOnUse" x="-8" y="-8" width="148" height="147">
      <rect ${box} class="jeff-wipe" pathLength="100" stroke="white" stroke-width="14" stroke-dasharray="100 100"/>
    </mask>
    <rect ${box} class="jeff-bounds" mask="url(#jeff-mask)" vector-effect="non-scaling-stroke"/>
    <rect ${box} class="jeff-tip" pathLength="100" stroke-dasharray="0.1 99.9"/>`
  const group = (piece, i) => {
    const px = left + dx * x(start[i]),
      py = top + dy * y(start[i])
    return `<g class="room-piece" role="button" tabindex="0" aria-label="${piece.name}" aria-describedby="room-help" data-piece="${i}" transform="translate(${px} ${py})">
    <g class="cutout">${image(piece.layer, px, py)}</g>
    <path class="footprint" d="${piece.outline}" transform="scale(${dx} ${dy})" vector-effect="non-scaling-stroke"/>
    ${i === 0 ? boundary : ''}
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
  // The calendar stays solved on restart. Jeff's size belongs to this run.
  let finishMove = progress.done ? moves.findIndex(outside) + 1 : 0
  const cutout = nodes[0].querySelector('.cutout')
  const footprint = nodes[0].querySelector('.footprint')
  let hop = null
  let drag = null
  function place(i, pos, fx = 0, fy = 0) {
    nodes[i].setAttribute(
      'transform',
      `translate(${left + dx * (x(pos) + fx)} ${top + dy * (y(pos) + fy)})`,
    )
  }
  function celebrate() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    hop = cutout.animate(
      [
        { transform: 'translate(0, 0)' },
        { transform: `translate(${-dx / 4}px, -13px)` },
        { transform: `translate(${-dx / 2}px, 0)` },
      ],
      { duration: 370, delay: 1200, easing: 'ease-in-out', fill: 'backwards' },
    )
    hop.onfinish = () => {
      hop = null
      update()
    }
  }
  function update() {
    const arrived = !finishMove && outside(here())
    if (arrived) {
      finishMove = moves.length
      celebrate()
    }
    const free = finishMove > 0
    yard.classList.toggle('reached', free)
    yard.classList.toggle('leaving', Boolean(hop))
    // Center the artwork over the left column of the former two-column box.
    cutout.setAttribute('transform', `translate(${free ? -dx / 2 : 0} 0)`)
    footprint.setAttribute('d', free ? freeJeff.outline : pieces[0].outline)
    nodes.forEach((node, i) => {
      place(i, here()[i])
      node.setAttribute(
        'aria-label',
        `${pieces[i].name}, row ${1 + y(here()[i])}, column ${1 + x(here()[i])}`,
      )
      node.setAttribute('tabindex', hop ? '-1' : '0')
      node.setAttribute('aria-disabled', String(Boolean(hop)))
      node.classList.remove('held')
    })
    $('moves').textContent = moves.length
    $('undoMove').disabled = moves.length <= finishMove
    $('restartRoom').disabled = Boolean(hop)
    if (arrived) {
      $('room-live').textContent =
        `Puzzle solved in ${moves.length} moves. Jeff is now one square wide and two tall.`
      finishPuzzle()
    }
  }
  function begin(i, id) {
    if (drag || hop) return
    const pos = here()[i]
    drag = { i, id, pos, start: pos, move: slide(here(), i, finishMove > 0) }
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
  function follow(e, dropping = false) {
    if (!drag || drag.id !== e.pointerId) return
    const tx = x(drag.start) + (e.clientX - drag.x) / drag.w
    const ty = y(drag.start) + (e.clientY - drag.y) / drag.h
    const { path, fx, fy } = followSlide(drag, 8, tx, ty, dropping)
    drag.pos = path.at(-1) ?? drag.pos
    if (!dropping) place(drag.i, drag.pos, fx, fy)
  }
  yard.onpointerdown = (e) => {
    const node = e.target.closest('[data-piece]')
    if (!node || e.button !== 0 || !e.isPrimary || hop) return
    if (drag && drag.id == null) finish(true)
    if (drag || hop) return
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
      follow(e, true)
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
    if (hop || drag?.id != null || !e.target.matches('[data-piece]')) return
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
    if (drag.move.canStep(drag.pos, drag.pos + step)) {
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
    if (moves.length <= finishMove) return
    moves.pop()
    save()
    update()
  }
  $('restartRoom').onclick = () => {
    finish(false)
    moves.length = 0
    finishMove = 0
    save()
    update()
  }
  update()
  return () => hop?.cancel()
}
