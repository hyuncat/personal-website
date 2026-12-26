import assert from 'node:assert/strict'
import test from 'node:test'
import {
  arrangeTiles,
  neighbor,
  slotAt,
  tileOrder,
} from '../public/secret/s3/calendar/puzzles/picture.js'
import { art, picture } from '../public/secret/s3/calendar/tiles.js'

test('only solved backs show the drawing, cropped in picture order', () => {
  for (const [index, id] of picture.entries()) {
    const plain = art(id, true, false)
    assert.equal(plain, art(id).replace('art front', 'art back'))
    const solved = art(id, true)
    assert.match(solved, /class="art back illustrated"[^>]*><\/span>$/)
    const [, x, y] = solved.match(/background-position:([\d.]+)% ([\d.]+)%/)
    assert.equal(Math.round((x * (879 - 271)) / 100), 33 + (index % 3) * 271)
    assert.equal(
      Math.round((y * (882 - 271)) / 100),
      33 + Math.floor(index / 3) * 271,
    )
  }
})

test('restore legacy arrangements but discard duplicate or missing tiles', () => {
  const initial = [1, 2, 3, 4, 5, 6, 7, 8, 9]
  for (const bad of [undefined, [], [1, ...picture.slice(1)], [...picture, 10]])
    assert.deepEqual(tileOrder(bad), initial)
  assert.deepEqual(tileOrder(picture), picture)
  assert.notEqual(tileOrder(picture), picture)
})

test('drag targets follow the grid bounds and keyboard swaps cannot wrap rows', () => {
  const box = { left: 22, top: 80, width: 315, height: 315 }
  assert.equal(slotAt(box, 22, 80), 0)
  assert.equal(slotAt(box, 180, 237), 4)
  assert.equal(slotAt(box, 336, 394), 8)
  assert.equal(slotAt(box, 337, 390), -1)
  assert.equal(slotAt(box, 10, 100), -1)
  assert.equal(neighbor(2, 'ArrowRight'), -1)
  assert.equal(neighbor(3, 'ArrowLeft'), -1)
  assert.equal(neighbor(3, 'ArrowDown'), 6)
  assert.equal(neighbor(4, 'ArrowUp'), 1)
})

function board(t, order, solved, menu) {
  const original = globalThis.matchMedia
  globalThis.matchMedia = () => ({ matches: true })
  t.after(() => {
    if (original) globalThis.matchMedia = original
    else delete globalThis.matchMedia
  })
  const box = { left: 0, top: 0, width: 300, height: 300 }
  const children = order.map((id, i) => {
    const attrs = new Set(solved ? ['data-solved', 'data-back'] : [])
    return {
      id,
      hash: `#tile-${id}`,
      focus() {},
      style: {},
      dataset: {},
      classList: { add() {}, remove() {} },
      get nextSibling() {
        return children[children.indexOf(this) + 1]
      },
      getBoundingClientRect: () => box,
      offsetLeft: (i % 3) * 100,
      offsetTop: Math.floor(i / 3) * 100,
      hasAttribute: (attr) => attrs.has(attr),
      toggleAttribute: (attr) =>
        attrs.has(attr) ? attrs.delete(attr) : attrs.add(attr),
      closest() {
        return this
      },
      setAttribute() {},
      setPointerCapture() {},
    }
  })
  const grid = {
    children,
    order,
    classList: {
      add() {},
      remove() {},
      toggle(_, joined) {
        grid.joined = joined
      },
    },
    getBoundingClientRect: () => box,
    insertBefore(tile, next) {
      if (tile === next) return
      children.splice(children.indexOf(tile), 1)
      children.splice(next ? children.indexOf(next) : children.length, 0, tile)
    },
  }
  arrangeTiles(grid, order, menu, (complete, moved) => {
    grid.complete = complete
    if (moved) grid.saved = [...order]
  })
  return grid
}

function gesture(grid, dx, dy, type = 'pointerup', duration = 120) {
  const start = {
    pointerId: 2,
    isPrimary: true,
    button: 0,
    target: grid.children[0],
    clientX: 50,
    clientY: 50,
    timeStamp: 0,
  }
  const end = {
    ...start,
    type,
    clientX: 50 + dx,
    clientY: 50 + dy,
    timeStamp: duration,
  }
  grid.onpointerdown(start)
  grid.onpointermove(end)
  grid['on' + type](end)
  let prevented = false
  grid.onclick({
    target: start.target,
    detail: 1,
    preventDefault: () => (prevented = true),
  })
  return prevented
}

test('dragging unsolved fronts previews and commits just the swapped pair without navigating', (t) => {
  const grid = board(t, tileOrder(), false)
  assert.equal(gesture(grid, 200, 200), true)
  assert.deepEqual(grid.saved, [9, 2, 3, 4, 5, 6, 7, 8, 1])
  assert.deepEqual(
    grid.children.map((tile) => tile.id),
    grid.saved,
  )
  assert.equal(grid.joined, false)
  assert.equal(gesture(grid, 1, 2), false)
})

test('dropping outside, cancelling or losing capture leaves the arrangement and faces alone', (t) => {
  const grid = board(t, [...picture], true)
  assert.equal(gesture(grid, -100, 200), true)
  assert.equal(gesture(grid, 100, 0, 'pointercancel'), true)
  assert.equal(gesture(grid, 0, 100, 'lostpointercapture'), true)
  assert.equal(grid.saved, undefined)
  assert.ok(grid.complete)
  assert.deepEqual(grid.order, picture)
})

test('all backs close the gaps, only the correct arrangement matches, and solved taps work both ways', (t) => {
  const grid = board(t, [9, 8, ...picture.slice(2)], true)
  assert.ok(grid.joined)
  assert.equal(grid.complete, false)
  assert.equal(gesture(grid, 100, 0), true)
  assert.ok(grid.complete)
  assert.deepEqual(grid.saved, picture)
  assert.equal(gesture(grid, 0, 0), true)
  assert.equal(grid.joined, false)
  assert.equal(grid.complete, false)
  assert.equal(gesture(grid, 0, 0), true)
  assert.ok(grid.joined)
  assert.ok(grid.complete)
})

test('a held unsolved front turns over, a tap reveals the front, then the puzzle opens', (t) => {
  const grid = board(t, tileOrder(), false)
  assert.equal(gesture(grid, 0, 0, 'pointerup', 550), true)
  assert.equal(grid.children[0].hasAttribute('data-back'), true)
  assert.equal(gesture(grid, 0, 0), true)
  assert.equal(grid.children[0].hasAttribute('data-back'), false)
  assert.equal(gesture(grid, 0, 0), false)
})

test('right-click offers the moved puzzle on either face without flipping it or opening it', (t) => {
  const open = { focus() {} }
  const turn = {}
  const menu = {
    children: [open, turn],
    style: {},
    offsetWidth: 160,
    offsetHeight: 80,
    showPopover() {
      this.visible = true
    },
    hidePopover() {
      this.visible = false
    },
  }
  globalThis.innerWidth = 320
  globalThis.innerHeight = 480
  t.after(() => {
    delete globalThis.innerWidth
    delete globalThis.innerHeight
  })
  const grid = board(t, tileOrder(), true, menu)
  gesture(grid, 200, 200)
  const tile = grid.children[0]
  for (const back of [true, false]) {
    let prevented = false
    grid.oncontextmenu({
      target: tile,
      clientX: 315,
      clientY: 475,
      preventDefault: () => (prevented = true),
    })
    assert.ok(prevented && menu.visible)
    assert.equal(open.href, '#tile-9')
    assert.equal(tile.hasAttribute('data-back'), back)
    assert.equal(menu.style.left, '152px')
    assert.equal(menu.style.top, '392px')
    turn.onclick()
    assert.equal(menu.visible, false)
    assert.equal(tile.hasAttribute('data-back'), !back)
  }
  gesture(grid, 0, 0)
  assert.equal(gesture(grid, 0, 0, 'pointerup', 600), true)
  assert.equal(tile.hasAttribute('data-back'), true)
})
