import { $ } from '../ui.js'
import {
  apartment,
  cameraThought,
  fieldPath,
  tile,
  itemIcon,
} from './irina-art.js'
import { signOff } from './irina-lettering.js'
import {
  cameras,
  columns,
  destinations,
  directions,
  discoveries,
  drop,
  initial,
  locked,
  objectives,
  pieces,
  returnHome,
  rows,
  slide,
  toyAtReach,
  toys,
  tubAt,
  unfinished,
  views,
  won,
  x,
  y,
} from './irina-board.js'

const icon = (d) =>
  `<svg width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.9" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`

export default function irina({ app, progress, header, save, finishPuzzle }) {
  app.innerHTML = `${header()}
    <p class="intro">Irina heard a noise outside the door while we were away. Help her get to safety in the bedroom!</p>
    <div class="yard-wrap irina-wrap">
      <div class="room-tools">
        <div class="move-count"><span class="tag">Moves</span><output id="moves" aria-label="Moves">0</output></div>
        <button class="quiet" id="undoMove">${icon('M9 5L3 11L9 17M4 11H14C19 11 21 13 21 19')} Undo</button>
        <button class="quiet" id="restartRoom">${icon('M3 4v6h6M3 10a9 9 0 1 1 .7 6')} Restart</button>
      </div>
      <div class="floor-plan">
        ${apartment()}
        <div class="irina-progress" aria-live="polite">${objectives.map(itemIcon).join('')}</div>
      </div>
      <div class="room-help sub center key-help" id="room-help">Arrow keys slide a piece. Space picks it up or drops it. Escape cancels.</div>
      <div id="room-live" role="status" class="key-help"></div>
    </div>`
  const board = $('apartment')
  const nodes = pieces.map((_, i) => board.querySelector(`[data-piece="${i}"]`))
  // Saves from the floor-marker version have no positions for the two toys.
  if (progress.apartment?.at(-1)?.positions.length !== pieces.length)
    progress.apartment = []
  const moves = progress.apartment
  const here = () => moves.at(-1) ?? initial
  // The tile stays solved across restarts, but the cameras belong to this run.
  const off = (progress.clockedOut ??= [])
  let finishMove = moves.findIndex(won) + 1
  if (!finishMove) off.length = 0
  const signingOff = () => off.length > 0 && off.length < cameras.length
  const lenses = [...board.querySelectorAll('[data-cam]')]
  const labels = lenses.map((el) => el.getAttribute('aria-label'))
  const announce = (text) => {
    $('room-live').textContent = text
  }
  const thought = $('irina-thought')
  const thoughts = $('camera-thoughts')
  const hideTimers = []
  let cameraTimer
  const animations = []
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  function animate(element, keyframes, duration, delay = 0) {
    if (!reducedMotion.matches)
      animations.push(
        element.animate(keyframes, { duration, delay, easing: 'ease-out' }),
      )
  }
  function stopEffects() {
    for (const animation of animations) animation.cancel()
    animations.length = 0
    thought.classList.remove('visible')
  }
  let drag = null,
    selection = null,
    hover = -1,
    timer = null
  const place = (i, p, fx = 0, fy = 0) => {
    nodes[i].setAttribute(
      'transform',
      `translate(${tile * (x(p) + fx)} ${tile * (y(p) + fy)})`,
    )
  }
  function light(positions) {
    const fields = views(positions, off)
    const zones = fields.map((cells, i) =>
      off.includes(i) ? [] : [cameras[i][0], ...cells],
    )
    $('wash').setAttribute('d', fieldPath(zones.flat()))
    $('active-wash').setAttribute('d', hover < 0 ? '' : fieldPath(zones[hover]))
    return fields
  }
  function showWord(i) {
    const bubble = thoughts.children[i]
    clearTimeout(hideTimers[i])
    bubble.classList.add('visible')
    hideTimers[i] = setTimeout(() => bubble.classList.remove('visible'), 1000)
  }
  function stopSignOff() {
    clearTimeout(cameraTimer)
    hideTimers.forEach(clearTimeout)
  }
  function clockOut() {
    const i = lenses.findIndex((_, j) => !off.includes(j))
    off.push(i)
    hover = -1
    save()
    update()
    showWord(i)
    if (signingOff()) cameraTimer = setTimeout(clockOut, 500)
    else announce(`${signOff.join(' ')} All cameras off. Irina can explore.`)
  }
  function replayWord(i) {
    if (off.length !== cameras.length) return
    showWord(i)
    announce(signOff[i])
  }
  lenses.forEach((el, i) => {
    el.onpointerenter = () => {
      if (drag || timer || off.includes(i)) return
      hover = i
      light(here().positions)
    }
    el.onpointerleave = () => {
      if (hover < 0) return
      hover = -1
      light(here().positions)
    }
    el.onclick = () => replayWord(i)
    el.onkeydown = (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return
      event.preventDefault()
      if (!event.repeat) replayWord(i)
    }
  })
  function updateCameras() {
    if (off.length && !thoughts.childElementCount) {
      thoughts.innerHTML = cameras.map((_, i) => cameraThought(i)).join('')
      // On a partial save, resume from the last camera that clocked out.
      if (signingOff()) {
        showWord(off.at(-1))
        cameraTimer = setTimeout(clockOut, 500)
      }
    }
    for (const [i, lens] of lenses.entries()) {
      const asleep = off.includes(i)
      const ready = off.length === cameras.length
      lens.classList.toggle('off', asleep)
      lens.setAttribute('role', ready ? 'button' : 'img')
      if (ready) lens.setAttribute('tabindex', '0')
      else lens.removeAttribute('tabindex')
      lens.setAttribute(
        'aria-label',
        asleep ? `Camera ${i + 1}, off. ${signOff[i]}` : labels[i],
      )
    }
    board.classList.toggle('signing-off', signingOff())
  }
  function update() {
    const state = here()
    if (won(state) && !off.length) {
      finishMove = moves.length
      off.push(0)
      hover = -1
      announce(`Irina made it home in ${finishMove} moves.`)
      if (progress.done) save()
      else finishPuzzle()
    }
    const waiting = signingOff()
    if (off.length) updateCameras()
    nodes.forEach((el, i) => {
      const p = state.positions[i]
      const fixed = locked(state, i)
      place(i, p)
      el.classList.remove('held')
      el.classList.toggle('locked', fixed)
      el.setAttribute(
        'aria-label',
        `${pieces[i].name}, column ${x(p) + 1}, row ${y(p) + 1}${fixed ? ', locked' : ''}`,
      )
      el.setAttribute('tabindex', waiting ? '-1' : '0')
      el.setAttribute('aria-disabled', String(waiting || fixed))
      if (pieces[i].toy)
        el.querySelector('.irina-art').style.transform =
          `rotate(${state.tilts?.[i] ?? 0}deg)`
    })
    board.classList.toggle('riding', Boolean(tubAt(state.positions)))
    board.classList.toggle('reached', Boolean(finishMove))
    light(state.positions)
    const order = discoveries(moves)
    for (const i of objectives) {
      const icon = $('found-' + i)
      icon.style.order = order.indexOf(i)
      icon.classList.toggle('discovered', !locked(state, i))
    }
    $('moves').textContent = moves.length
    $('undoMove').disabled = moves.length <= finishMove
    $('undoMove').hidden = waiting
  }
  function clearSelection() {
    selection = null
    $('slide-spots').replaceChildren()
  }
  function release() {
    const id = drag?.id
    if (drag) nodes[drag.i].classList.remove('held')
    drag = null
    if (typeof id === 'number' && board.hasPointerCapture(id))
      board.releasePointerCapture(id)
  }
  function finish(keep) {
    if (!drag) return
    const { pos, i, move, nudged } = drag
    const before = here()
    release()
    if (keep && (pos !== before.positions[i] || nudged !== undefined)) {
      moves.push(drop(before, move.at(pos), nudged))
      save()
    }
    update()
    const state = here()
    if (state === before) return
    let delay = 0
    for (const toy of toys) {
      if (state.tilts[toy] !== before.tilts?.[toy]) {
        fight(toy, before.tilts?.[toy] ?? 0, delay)
        delay += 480
      }
    }
    if (state.positions[0] !== before.positions[0] && unfinished(state)) {
      thought.classList.add('visible')
      announce('I have unfinished business...')
    }
  }
  function caught(positions) {
    release()
    clearSelection()
    stopEffects()
    // Hold the exact layout that exposed Irina until the message fades.
    positions.forEach((p, i) => place(i, p))
    board.classList.remove('riding')
    light(positions)
    moves.push(returnHome(here()))
    save()
    board.classList.add('caught')
    $('undoMove').disabled = $('restartRoom').disabled = true
    announce('You got caught...')
    timer = setTimeout(() => {
      timer = null
      board.classList.remove('caught')
      $('restartRoom').disabled = false
      update()
      announce('Irina and all the objects are back at their starting spots.')
    }, 2400)
  }
  function hop(from, to) {
    const dx = tile * (x(from) - x(to)),
      dy = tile * (y(from) - y(to))
    animate(
      nodes[0].querySelector('.irina-art'),
      [
        { transform: `translate(${dx}px,${dy}px) scale(1.05,.87)` },
        {
          transform: `translate(${dx * 0.52}px,${dy * 0.52 - 45}px) scale(1.13)`,
          offset: 0.43,
        },
        { transform: 'translate(0,5px) scale(1.1,.82)', offset: 0.82 },
        { transform: 'none' },
      ],
      370,
    )
  }
  function fight(i, from, delay) {
    const { positions, tilts } = here()
    const dx = x(positions[i]) - x(positions[0])
    const dy = y(positions[i]) - y(positions[0])
    const angle = tilts[i]
    // Two quick lunges towards the toy, each followed by a smaller rebound.
    const pounce = (distance, lift, twist) =>
      `translate(${dx * distance}px,${dy * distance - lift}px) rotate(${twist * (dx || -dy)}deg)`
    animate(
      nodes[0].querySelector('.irina-art'),
      [
        { transform: 'none' },
        { transform: pounce(-6, -3, -9), offset: 0.14 },
        { transform: pounce(36, 6, 16), offset: 0.32 },
        { transform: pounce(5, 1, -11), offset: 0.53 },
        { transform: pounce(28, 4, 12), offset: 0.69 },
        { transform: 'none' },
      ],
      510,
      delay,
    )
    const toy = nodes[i]
    animate(
      toy.querySelector('.irina-art'),
      [
        { transform: `rotate(${from}deg)` },
        { transform: pounce(8, 9, 32), offset: 0.2 },
        { transform: pounce(-3, 1, -16), offset: 0.45 },
        { transform: pounce(7, 4, 26), offset: 0.65 },
        { transform: `rotate(${angle}deg)` },
      ],
      410,
      delay + 95,
    )
    const swat = toy.querySelector('.swat')
    swat.setAttribute(
      'transform',
      `translate(${43 - dx * 37} ${43 - dy * 37}) rotate(${dy === -1 ? 180 : 0})`,
    )
    animate(
      swat,
      [
        { opacity: 0 },
        { opacity: 1 },
        { opacity: 0 },
        { opacity: 1 },
        { opacity: 0 },
      ],
      330,
      delay + 85,
    )
    announce(`Irina wrestled with ${pieces[i].name}.`)
  }
  function explainLock(i) {
    clearSelection()
    const hint = pieces[i].tub
      ? 'Slide Irina into this tub before you move it.'
      : `Stop Irina on the floor beside ${pieces[i].name} to unlock the toy.`
    announce(hint)
  }
  function begin(i, id) {
    clearSelection()
    stopEffects()
    hover = -1
    const state = here()
    drag = { i, id, pos: state.positions[i], move: slide(state, i) }
    nodes[i].classList.add('held')
  }
  function position(fx = 0, fy = 0) {
    const { i, pos, move } = drag
    place(i, pos, fx, fy)
    if (move.riding)
      place(0, here().positions[0] + pos - here().positions[i], fx, fy)
  }
  // Check every intermediate square, including when furniture uncovers a stationary cat.
  function advance(to) {
    const { pos, move, i } = drag
    drag.pos = to
    const next = move.at(to),
      fields = light(next)
    if (fields.some((field) => field.includes(next[0]))) {
      caught(next)
      return
    }
    position()
    if (i === 0) {
      const inside = tubAt(next)
      board.classList.toggle('riding', Boolean(inside))
      if (move.landing(to)) {
        finish(true)
        hop(pos, to)
        announce(
          'Irina jumped into the tub. Drag its free end to move them together.',
        )
      }
    }
  }
  function select(i, k) {
    const paths = destinations(here(), i)
    if (!paths.size) return
    selection = { i, k, paths }
    $('slide-spots').innerHTML = [...paths.keys()]
      .map(
        (p) =>
          `<circle cx="${(x(p + k) + 0.5) * tile}" cy="${(y(p + k) + 0.5) * tile}" r="9"/>`,
      )
      .join('')
  }
  function travel(i, path) {
    begin(i, 'tap')
    let index = 0
    function tick() {
      timer = null
      advance(path[index++])
      if (!drag) return
      if (index === path.length) finish(true)
      else timer = setTimeout(tick, 88)
    }
    tick()
  }

  // As in Touch grass, track fractional offsets along the free axis and follow
  // each turn before a pointer-up commits the entire drag as a single move.
  function follow(e) {
    if (!drag || drag.id !== e.pointerId) return
    const { i, move, w, h } = drag
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y
    if (Math.abs(dx) + Math.abs(dy) > 5) drag.moved = true
    const start = here().positions[i]
    const tx = x(start) + dx / w,
      ty = y(start) + dy / h
    if (i === 0)
      drag.nudged = toyAtReach(
        here().positions,
        Math.round(ty) * columns + Math.round(tx),
      )
    for (let n = 0; n < columns + rows; n++) {
      const a = tx - x(drag.pos),
        b = ty - y(drag.pos)
      const horizontal = [Math.sign(a), a, 0],
        vertical = [Math.sign(b) * columns, 0, b]
      const options =
        Math.abs(a) >= Math.abs(b)
          ? [horizontal, vertical]
          : [vertical, horizontal]
      const step = options.find(
        ([off]) => off && move.canStep(drag.pos, drag.pos + off),
      )
      if (!step) {
        position()
        return
      }
      if (Math.max(Math.abs(step[1]), Math.abs(step[2])) <= 0.5) {
        position(step[1], step[2])
        return
      }
      advance(drag.pos + step[0])
      if (!drag) return
    }
  }
  board.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0 || timer || signingOff()) return
    if (drag?.id === null) finish(true)
    if (drag || signingOff()) return
    const rect = board.getBoundingClientRect()
    const w = (tile * rect.width) / 806,
      h = (tile * rect.height) / 1150
    const hit =
      Math.floor((e.clientX - rect.left) / w - 16 / tile) +
      columns * Math.floor((e.clientY - rect.top) / h - 16 / tile)
    const target = e.target.closest('[data-piece]')
    const path = selection?.paths.get(hit - selection.k)
    if (path && target !== nodes[selection.i]) {
      e.preventDefault()
      travel(selection.i, path)
      return
    }
    if (!target) {
      clearSelection()
      return
    }
    e.preventDefault()
    target.focus({ preventScroll: true })
    const i = Number(target.dataset.piece)
    if (
      selection?.i === 0 &&
      pieces[i].toy &&
      toyAtReach(here().positions, here().positions[i]) === i
    ) {
      begin(0, 'tap')
      drag.nudged = i
      finish(true)
      return
    }
    if (locked(here(), i)) return explainLock(i)
    begin(i, e.pointerId)
    Object.assign(drag, {
      x: e.clientX,
      y: e.clientY,
      w,
      h,
      k: hit - drag.pos,
      path,
    })
    board.setPointerCapture(e.pointerId)
  }
  board.onpointermove = (e) => {
    if (!drag || drag.id !== e.pointerId) return
    for (const sample of e.getCoalescedEvents?.() || []) follow(sample)
    follow(e)
  }
  board.onpointerup = (e) => {
    follow(e)
    if (!drag || drag.id !== e.pointerId) return
    const { i, moved, k, path } = drag
    finish(true)
    if (!moved && !signingOff()) {
      if (path) travel(i, path)
      else select(i, k)
    }
  }
  board.onpointercancel = board.onlostpointercapture = (e) => {
    if (drag?.id === e.pointerId) finish(false)
  }
  board.onkeydown = (e) => {
    if (
      timer ||
      signingOff() ||
      drag?.id != null ||
      !e.target.matches('[data-piece]')
    )
      return
    const i = Number(e.target.dataset.piece)
    if (e.key === 'Escape') {
      clearSelection()
      stopEffects()
      finish(false)
      return
    }
    if (locked(here(), i)) {
      if (e.key === ' ' || e.key === 'Enter' || e.key.startsWith('Arrow')) {
        e.preventDefault()
        explainLock(i)
      }
      return
    }
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault()
      if (!e.repeat) {
        if (drag) finish(true)
        else begin(i, null)
      }
      return
    }
    const d = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].indexOf(e.key)
    if (d === -1) return
    e.preventDefault()
    const single = !drag
    if (single) begin(i, null)
    const to = drag.pos + directions[d]
    drag.nudged =
      i === 0 && drag.pos === here().positions[0]
        ? toyAtReach(here().positions, to)
        : undefined
    if (drag.move.canStep(drag.pos, to)) {
      advance(to)
      if (drag)
        announce(`${pieces[i].name}, column ${x(to) + 1}, row ${y(to) + 1}`)
    } else if (drag.nudged === undefined) announce('Blocked.')
    if (single) finish(true)
  }
  board.onfocusout = () => {
    if (drag?.id === null) finish(true)
  }
  function reset(undo) {
    clearTimeout(timer)
    timer = null
    release()
    clearSelection()
    stopEffects()
    if (undo) {
      if (moves.length > finishMove) moves.pop()
    } else {
      moves.length = 0
      finishMove = 0
      off.length = 0
      hover = -1
      stopSignOff()
      thoughts.replaceChildren()
      updateCameras()
    }
    save()
    update()
  }
  $('undoMove').onclick = () => reset(true)
  $('restartRoom').onclick = () => reset(false)
  update()
  return () => {
    clearTimeout(timer)
    stopSignOff()
    stopEffects()
  }
}
