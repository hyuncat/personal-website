import { start } from '../public/secret/s3/calendar/puzzles/touch-grass.js'

// One piece and destination per drag, in the same format as a saved win.
export function yardMoves() {
  const positions = start.slice()
  return `
    1-16 2-18 4-20 2-19 1-17 3-25 5-35 3-50 1-33 2-16
    1-25 5-41 4-35 1-20 0-25 1-2 0-19 5-25 4-33 0-35
    1-20 5-27 2-2 5-16 4-10 0-27 3-33 0-35 5-27 3-17 0-50`
    .trim()
    .split(/\s+/)
    .map((step) => {
      const [i, to] = step.split('-').map(Number)
      positions[i] = to
      return positions.slice()
    })
}
