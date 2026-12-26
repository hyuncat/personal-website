// The sketch fits a 9 by 13 grid. Positions are row * 9 + column.
export const columns = 9
export const rows = 13
export const x = (p) => p % columns
export const y = (p) => Math.floor(p / columns)
export const directions = [-columns, 1, columns, -1]
export const pieces = [
  { name: 'Irina', start: 30, cells: [0] },
  { name: 'Shoe rack', start: 2, cells: [0, 1] },
  { name: 'Upper desk and chair', start: 24, cells: [0, 1, 9] },
  { name: 'Lower desk and chair', start: 25, cells: [1, 9, 10] },
  { name: 'Office boxes', start: 42, cells: [0] },
  { name: 'TV stand', start: 85, cells: [0, 9] },
  { name: 'Coffee table', start: 87, cells: [0, 9] },
  { name: 'Sofa', start: 89, cells: [0, 9] },
  { name: 'Keyboard and stool', start: 103, cells: [0, 9, 10] },
  { name: 'Bench', start: 115, cells: [0, 1] },
  { name: 'Bed', start: 90, cells: [0, 1, 9, 10] },
  { name: 'Nightstand', start: 101, cells: [0] },
  { name: 'Slippers', start: 12, cells: [0] },
  { name: 'Crumpled box', start: 13, cells: [0] },
  { name: 'Entry coat rack', start: 18, cells: [0] },
  { name: 'Upper tub', start: 27, cells: [0, 9], tub: true },
  { name: 'Litter box', start: 37, cells: [0] },
  { name: 'Upper toilet', start: 38, cells: [0] },
  { name: 'Upper sink', start: 39, cells: [0] },
  { name: 'Vanity', start: 45, cells: [0, 1] },
  { name: 'Lower tub', start: 48, cells: [0, 9], tub: true },
  { name: 'Washer', start: 49, cells: [0] },
  { name: 'Fridge', start: 51, cells: [0] },
  { name: 'Stove', start: 52, cells: [0] },
  { name: 'Kitchen sink', start: 53, cells: [0, 9] },
  { name: 'Lower toilet', start: 54, cells: [0] },
  { name: 'Table', start: 58, cells: [0, 9] },
  { name: 'Clothes rail', start: 63, cells: [0, 1] },
  { name: 'Kitchen counter', start: 69, cells: [0, 1, 2] },
  { name: 'Laundry', start: 72, cells: [0] },
  { name: 'Hall box', start: 21, cells: [0] },
  { name: 'Bath box', start: 28, cells: [0] },
  { name: 'Delivery box', start: 50, cells: [0] },
  { name: 'Kitchen box', start: 59, cells: [0] },
  { name: 'Closet box', start: 65, cells: [0] },
  { name: 'Living room box', start: 80, cells: [0] },
  { name: 'Bedroom box', start: 92, cells: [0] },
  { name: 'Sonic', start: 44, cells: [0], toy: true },
  { name: 'Knuckles', start: 106, cells: [0], toy: true },
]
// Reading order also determines the words the cameras leave behind.
export const cameras = [
  [1, 2, 3],
  [23, 2],
  [55, 1],
  [61, 3],
  [79, 2, 3],
  [86, 1],
  [110, 0, 1, 3],
]
export const toys = pieces.flatMap((piece, i) => (piece.toy ? [i] : []))
export const goal = 108
export const initial = {
  positions: pieces.map((piece) => piece.start),
  collected: 0,
  tilts: {},
}
const tubs = pieces.flatMap((piece, i) => (piece.tub ? [i] : []))
// One saved bit per toy and tub, independent of where the block moves.
export const objectives = [...toys, ...tubs]
const bit = (i) => 1 << objectives.indexOf(i)
export const locked = (state, i) =>
  objectives.includes(i) && !(state.collected & bit(i))
const mounts = new Set(cameras.map(([p]) => p))
const floor = Array.from({ length: columns * rows }, (_, i) => i).filter(
  (p) => y(p) >= 2 || x(p) < 4 + y(p),
)
const indoors = new Set(floor)

// Wall segments lie on grid lines. Touching a door jamb blocks a sight line.
const vertical = [
  [4, 0, 1],
  [5, 1, 4],
  [4, 3, 8],
  [4, 9, 13],
  [2, 7, 8],
]
const horizontal = [
  [1, 4, 5],
  [2, 5, 9],
  [3, 0, 2],
  [3, 3, 4],
  [5, 0, 4],
  [5, 6, 9],
  [7, 0, 2],
  [9, 0, 2],
]
function crosses(walls, u, v, s, t) {
  return walls.some(([edge, lo, hi]) => {
    if ((u - edge) * (s - edge) >= 0) return false
    const at = v + ((t - v) * (edge - u)) / (s - u)
    return lo <= at && at <= hi
  })
}
function clear(i, j) {
  const a = x(i) + 0.5,
    b = y(i) + 0.5,
    c = x(j) + 0.5,
    d = y(j) + 0.5
  return !crosses(vertical, a, b, c, d) && !crosses(horizontal, b, a, d, c)
}
export function adjacent(p, q) {
  return (
    indoors.has(q) &&
    Math.abs(x(p) - x(q)) + Math.abs(y(p) - y(q)) === 1 &&
    clear(p, q)
  )
}
// Check both the leading edges and the internal joins of multi-square furniture.
function fits(cells, p) {
  return cells.every((k) => {
    const q = p + k
    if (!indoors.has(q) || mounts.has(q) || x(q) !== x(p) + x(k)) return false
    return cells.every(
      (l) =>
        Math.abs(x(p + l) - x(q)) + Math.abs(y(p + l) - y(q)) !== 1 ||
        clear(q, p + l),
    )
  })
}

// For each camera, keep the squares on the ray to each visible cell center.
// A ray grazing a single corner of a piece can still pass.
const rays = cameras.map(([p, ...angles]) =>
  floor.flatMap((q) => {
    const a = x(q) - x(p),
      b = y(q) - y(p)
    if (
      mounts.has(q) ||
      !angles.some((d) => [-b, a, b, -a][d] >= Math.abs(d % 2 ? b : a)) ||
      !clear(p, q)
    )
      return []
    const blockers = floor.filter((k) => {
      if (k === p || k === q) return false
      const u = x(k) - x(p),
        v = y(k) - y(p)
      if (
        u * a < 0 ||
        v * b < 0 ||
        Math.abs(u) > Math.abs(a) ||
        Math.abs(v) > Math.abs(b)
      )
        return false
      return 2 * Math.abs(u * b - v * a) < Math.abs(a) + Math.abs(b)
    })
    return [{ q, blockers }]
  }),
)

function occupied(positions, except) {
  const set = new Set()
  for (let i = 1; i < positions.length; i++) {
    if (i === except) continue
    for (const k of pieces[i].cells) set.add(positions[i] + k)
  }
  return set
}
export function views(positions, off = []) {
  const solid = occupied(positions)
  return rays.map((lines, i) =>
    off.includes(i)
      ? []
      : lines
          .filter(
            ({ q, blockers }) =>
              !solid.has(q) && !blockers.some((k) => solid.has(k)),
          )
          .map(({ q }) => q),
  )
}
export const caught = (positions, off) =>
  views(positions, off).some((view) => view.includes(positions[0]))
export function tubAt(positions, p = positions[0]) {
  return tubs.find((i) => pieces[i].cells.includes(p - positions[i]))
}

// Build once at pickup. All other pieces stay fixed until this one is dropped.
export function slide(state, i) {
  const { positions } = state
  const fixed = locked(state, i)
  const { cells } = pieces[i]
  const riding = i !== 0 && tubAt(positions) === i
  const blocked = occupied(positions, i)
  if (i && !riding) blocked.add(positions[0])
  if (!i)
    for (const j of tubs)
      for (const k of pieces[j].cells) blocked.delete(positions[j] + k)
  function canStep(from, to) {
    return (
      !fixed &&
      fits(cells, to) &&
      cells.every((k) => adjacent(from + k, to + k) && !blocked.has(to + k))
    )
  }
  function at(p) {
    const next = positions.slice()
    if (riding) next[0] += p - positions[i]
    next[i] = p
    return next
  }
  const landing = (p) =>
    i === 0 &&
    tubAt(positions, p) !== undefined &&
    tubAt(positions, p) !== tubAt(positions)
  return { canStep, at, landing, riding }
}

// A tap uses the same one-tile steps as a drag, including any camera crossings.
export function destinations(state, i) {
  const { positions } = state
  const { canStep, landing } = slide(state, i)
  const queue = [positions[i]],
    paths = new Map([[positions[i], []]])
  for (const p of queue)
    for (const d of directions) {
      const q = p + d
      if (paths.has(q) || !canStep(p, q)) continue
      paths.set(q, [...paths.get(p), q])
      if (!landing(q)) queue.push(q)
    }
  paths.delete(positions[i])
  return paths
}

// A second nudge towards a toy is a new swat, even if Irina didn't move.
export function toyAtReach(positions, target) {
  if (tubAt(positions) !== undefined || !adjacent(positions[0], target)) return
  return toys.find((i) => positions[i] === target)
}

export function drop(previous, positions, nudged) {
  let collected = previous.collected
  const tilts = { ...previous.tilts }
  const moved = positions[0] !== previous.positions[0]
  const tub = tubAt(positions)
  if (tub !== undefined) {
    if (moved) collected |= bit(tub)
  } else {
    for (const i of toys) {
      if ((!moved && nudged !== i) || !adjacent(positions[0], positions[i]))
        continue
      collected |= bit(i)
      const direction = positions[i] > positions[0] ? 1 : -1
      tilts[i] = tilts[i] ? -tilts[i] : direction * 14
    }
  }
  return { positions, collected, tilts }
}
const ready = (state) => state.collected === (1 << objectives.length) - 1
export const won = (state) => ready(state) && state.positions[0] === goal

export const unfinished = (state) =>
  !ready(state) && state.positions[0] === goal

// Derive the order from saved moves so a reload or undo preserves it.
export function discoveries(history) {
  const found = new Set()
  for (const state of history) {
    for (const i of objectives) if (!locked(state, i)) found.add(i)
    if (found.size === objectives.length) break
  }
  return [...found]
}

export function returnHome(state) {
  return { ...state, positions: initial.positions.slice() }
}
