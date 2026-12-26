import {
  directions,
  drop,
  initial,
  slide,
} from '../public/secret/s3/calendar/puzzles/irina-board.js'

// One number per pickup, followed by that drag's individual grid steps.
export const toSonic = '31RUL 12LL 30UL 0LLL 16URU 15R 16RU 4LU 0RURRDDRRR'
export const route = `
  ${toSonic} 32ULUULLDR 33R 6DD 7LLU 6U 8R 5DD
  0LLDDDDLDDR 5UU 8L 0D 6D 7DR 6UU 0R 38R 0L 6DD 7LU 0U
  6U 8R 5DD 0LUUL 0UU 20D 0D 10U 11RU 36DLD
  10RD 0DLLLDDD
`

// Keep the move count and discovery order of a real win.
export function endingMoves() {
  let state = initial
  return route
    .trim()
    .split(/\s+/)
    .map((token) => {
      const [, index, path] = token.match(/^(\d+)([URDL]+)$/)
      const i = Number(index)
      const move = slide(state, i)
      let p = state.positions[i]
      for (const step of path) p += directions['URDL'.indexOf(step)]
      state = drop(state, move.at(p))
      return state
    })
}
