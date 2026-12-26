import { picture } from '../tiles.js'

export function tileOrder(saved) {
  return Array.isArray(saved) &&
    saved.length === picture.length &&
    picture.every((id) => saved.includes(id))
    ? [...saved]
    : [1, 2, 3, 4, 5, 6, 7, 8, 9]
}

// Hit-test the stationary grid, even while the tile under the pointer is
// moving into the space the player just vacated.
export function slotAt({ left, top, width, height }, x, y) {
  const col = Math.floor(((x - left) * 3) / width)
  const row = Math.floor(((y - top) * 3) / height)
  return col < 0 || col > 2 || row < 0 || row > 2 ? -1 : row * 3 + col
}

export function neighbor(index, key) {
  if (key === 'ArrowLeft' && index % 3 > 0) return index - 1
  if (key === 'ArrowRight' && index % 3 < 2) return index + 1
  if (key === 'ArrowUp' && index > 2) return index - 3
  if (key === 'ArrowDown' && index < 6) return index + 3
  return -1
}

export function arrangeTiles(grid, order, menu, changed) {
  const tiles = [...grid.children]
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let press
  let skipClick = false

  grid.onanimationend = (event) => {
    if (event.animationName === 'flip')
      event.target.closest('.tile').classList.remove('flipping')
  }

  function update(swapped = false) {
    const backs = tiles.every((tile) => tile.hasAttribute('data-back'))
    grid.classList.toggle('joined', backs)
    changed(backs && order.every((id, i) => id === picture[i]), swapped)
  }

  function flip(tile) {
    tile.classList.remove('flipping')
    tile.toggleAttribute('data-back')
    tile.setAttribute(
      'aria-label',
      tile.hasAttribute('data-back')
        ? tile.dataset.backLabel
        : tile.dataset.front,
    )
    update()
  }

  function openMenu(tile, pointer) {
    const [open, turn] = menu.children
    open.href = tile.hash
    open.onclick = () => menu.hidePopover()
    turn.onclick = () => {
      menu.hidePopover()
      flip(tile)
      tile.focus({ preventScroll: true })
    }
    menu.onkeydown = (event) => {
      if (event.key === 'Tab') {
        menu.hidePopover()
        return
      }
      if (event.key === ' ' && event.target === open) {
        event.preventDefault()
        open.click()
        return
      }
      if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return
      event.preventDefault()
      const first =
        event.key === 'Home' || (event.key !== 'End' && event.target === turn)
      const item = first ? open : turn
      item.focus({ preventScroll: true })
    }
    menu.ontoggle = (event) => {
      if (event.newState === 'closed' && grid.isConnected && !press) update()
    }
    changed(false)
    tile.focus({ preventScroll: true })
    menu.showPopover()
    const box = tile.getBoundingClientRect()
    const x = pointer?.clientX ?? box.left + box.width / 2
    const y = pointer?.clientY ?? box.top + box.height / 2
    menu.style.left = `${Math.max(8, Math.min(x, innerWidth - menu.offsetWidth - 8))}px`
    menu.style.top = `${Math.max(8, Math.min(y, innerHeight - menu.offsetHeight - 8))}px`
    open.focus({ preventScroll: true })
  }

  function swap(a, b) {
    const i = tiles.indexOf(a)
    const j = tiles.indexOf(b)
    const before = [a, b].map((tile) => tile.getBoundingClientRect())
    ;[tiles[i], tiles[j]] = [b, a]
    ;[order[i], order[j]] = [order[j], order[i]]
    // Move the actual links so tab order follows the drawing. Clear both
    // preview offsets before measuring where each tile will land.
    const next = a.nextSibling
    grid.insertBefore(a, b)
    grid.insertBefore(b, next === b ? a : next)
    for (const tile of [a, b]) {
      tile.classList.remove('flipping')
      tile.style.translate = ''
    }
    if (!reduced.matches)
      for (const [index, tile] of [a, b].entries()) {
        const after = tile.getBoundingClientRect()
        const dx = before[index].left - after.left
        const dy = before[index].top - after.top
        tile.animate(
          { translate: [`${dx}px ${dy}px`, '0px 0px'] },
          { duration: 210, easing: 'cubic-bezier(.2,.8,.2,1)' },
        )
      }
    update(true)
  }

  function preview(target) {
    if (press.target === target) return
    if (press.target) press.target.style.translate = ''
    press.target = target
    if (!target) return
    const { tile } = press
    target.style.translate = `${tile.offsetLeft - target.offsetLeft}px ${tile.offsetTop - target.offsetTop}px`
  }

  grid.onpointerdown = (event) => {
    const tile = event.target.closest('.tile')
    if (
      !tile ||
      press ||
      !event.isPrimary ||
      event.button !== 0 ||
      event.ctrlKey
    )
      return
    skipClick = false
    tile.setPointerCapture(event.pointerId)
    // A new gesture can interrupt the pause before the first prompt.
    changed(false)
    press = {
      tile,
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      time: event.timeStamp,
    }
  }

  function move(event) {
    if (event.pointerId !== press?.id) return
    const { tile, x, y } = press
    const dx = event.clientX - x
    const dy = event.clientY - y
    if (!press.dragging) {
      if (Math.hypot(dx, dy) < 7) return
      press.dragging = true
      tile.classList.remove('flipping')
      tile.classList.add('lifted')
      grid.classList.add('moving')
    }
    const slot = slotAt(
      grid.getBoundingClientRect(),
      event.clientX,
      event.clientY,
    )
    preview(tiles[slot] === tile ? null : tiles[slot])
    tile.style.translate = `${dx}px ${dy}px`
  }
  grid.onpointermove = move

  function end(event) {
    if (event.pointerId !== press?.id) return
    const released = event.type === 'pointerup'
    if (released) move(event)
    const { tile, target, dragging, time } = press
    press = null
    const held = event.timeStamp - time >= 450
    skipClick = !released || dragging || held
    if (dragging) {
      grid.classList.remove('moving')
      tile.classList.remove('lifted')
      if (released && target) swap(tile, target)
      else {
        tile.style.translate = ''
        if (target) target.style.translate = ''
        update()
      }
    } else if (released && held) {
      if (event.pointerType === 'touch' && tile.hasAttribute('data-solved')) {
        // Let the synthesized tap land on the tile before showing the menu.
        requestAnimationFrame(() => {
          if (grid.isConnected && !press) openMenu(tile, event)
        })
      } else flip(tile)
    } else update()
  }
  grid.onpointerup = grid.onpointercancel = grid.onlostpointercapture = end
  grid.oncontextmenu = (event) => {
    const tile = event.target.closest('.tile')
    if (!tile) return
    event.preventDefault()
    // Touch opens the menu on release so a hold can still become a drag.
    if (!press) openMenu(tile, event)
  }
  grid.onclick = (event) => {
    const tile = event.target.closest('.tile')
    if (!tile) return
    if (skipClick && event.detail) event.preventDefault()
    else if (event.ctrlKey) {
      event.preventDefault()
      openMenu(tile, event)
    } else if (
      tile.hasAttribute('data-back') ||
      tile.hasAttribute('data-solved')
    ) {
      event.preventDefault()
      flip(tile)
    }
  }
  grid.onkeydown = (event) => {
    const tile = event.target.closest('.tile')
    if (!tile || press || event.metaKey || event.ctrlKey || event.altKey) return
    if (
      event.key === 'ContextMenu' ||
      (event.key === 'F10' && event.shiftKey)
    ) {
      event.preventDefault()
      openMenu(tile)
    } else if (
      event.key === 'Enter' &&
      event.shiftKey &&
      !tile.hasAttribute('data-back')
    ) {
      event.preventDefault()
      location.hash = tile.hash
    } else if (event.key === ' ') {
      event.preventDefault()
      if (!event.repeat) flip(tile)
    } else if (event.key.startsWith('Arrow')) {
      event.preventDefault()
      const other = tiles[neighbor(tiles.indexOf(tile), event.key)]
      if (!other) return
      if (event.shiftKey) {
        swap(tile, other)
        tile.focus({ preventScroll: true })
      } else other.focus({ preventScroll: true })
    }
  }
  update()
}
