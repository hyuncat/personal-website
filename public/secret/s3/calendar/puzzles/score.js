import { count, seq } from '../ui.js'

const names = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']
export const keys = count(25).map((i) => {
  const letter = names[i % 12]
  const octave = 4 + Math.floor(i / 12)
  const step = (octave - 4) * 7 + 'CDEFGAB'.indexOf(letter[0])
  return {
    pitch: i + 60,
    name: letter + octave,
    sharp: letter.includes('♯'),
    step,
  }
})

// Single voice, in the octaves on Jeff's page.
export const melody = [
  'F♯5 G4 B4 F♯5 F5 G4 B4 G4',
  'E5 G4 B4 E5 D5 G4 B4 G4',
  'A4 F♯4 D5 F♯4 C5 B4 A4 G4',
  'G4 D4 G4 B4 E5',
].flatMap((bar) =>
  bar.split(' ').map((name) => keys.find((key) => key.name === name).pitch),
)
export const matches = (notes) =>
  notes.length === melody.length && melody.every((n, i) => n === notes[i])

export const capacity = (freePlay) => (freePlay ? 4 * 8 : melody.length)

// The tied Gs take two entries but sound once. One final press fills two beats.
// In free play every key press occupies one eighth, even across bar lines.
export function rhythm(notes, freePlay = false) {
  const durations = notes.map(() => 1)
  if (freePlay) return durations
  if (notes.length > 24 && notes[23] === notes[24]) {
    durations[23] = 2
    durations[24] = 0
  }
  if (notes.length === melody.length) durations[28] = 4
  return durations
}

// A space on the staff is 10 units. Middle C sits on the first ledger line.
const barWidth = 188
const headerWidth = 82
const sharp =
  '<path d="M-2 -10v22 M2 -12v22" stroke="currentColor" stroke-width="1.5"/><path d="M-4.5 -4l9 -3v3l-9 3zM-4.5 4l9 -3v3l-9 3z"/>'
const natural =
  '<path d="M-3 -11v18l6 -2v-3l-4.5 1.5v-7L3 -5v-3l-4.5 1.5V-11zM1.5 -6v17H3V-6z"/>'
const clef = `<g fill="none" stroke="currentColor" stroke-linecap="round">
  <path d="M24 84C5 84 4 66 16 57C30 47 34 38 25 26C17 36 24 56 28 81C32 102 28 110 21 107Q15 105 17 100" stroke-width="2.6"/>
  <path d="M24 84C8 82 9 66 18 59Q37 39 25 28M18 79C12 67 32 60 35 72Q38 84 24 84" stroke-width="4.2"/>
  <circle cx="18" cy="100" r="3.6" fill="currentColor"/>
</g>`
const four =
  '<path d="M0 13Q6 6 8 0H12L4 12H10V6L13 4V12H16V15H13V17L15 19H7L10 17V15H0Z"/>'

function notation(notes, freePlay) {
  const durations = rhythm(notes, freePlay)
  const accidentals = new Map()
  return notes.map((pitch, i) => {
    if (i % 8 === 0) accidentals.clear()
    const { name, step, sharp: raised } = keys[pitch - 60]
    const wasSharp = accidentals.get(step) ?? name.startsWith('F')
    accidentals.set(step, raised)
    const symbol = raised === wasSharp ? '' : raised ? sharp : natural
    return {
      i,
      x: position(i),
      y: 98 - step * 5,
      name,
      symbol,
      duration: durations[i],
    }
  })
}

// Leave a little space between beams for accidentals.
const position = (i) => 16 + (i % 8) * 21 + (i % 8 >= 4 ? 7 : 0)

function group(points, selected, editable, accents) {
  if (!points.length) return ''
  const first = points[0]
  const last = points.at(-1)
  const half = first.duration === 4
  const down = points.some((p) => p.y < 68) || (half && first.y === 68)
  const dx = down ? -5 : 5
  const ys = points.map((p) => p.y)
  const end = down
    ? Math.min(125, Math.max(...ys) + 27)
    : Math.max(8, Math.min(...ys) - 27)
  let beam = ''
  if (points.length > 1) {
    beam = `<path d="M${first.x + dx - 0.9} ${end}H${last.x + dx + 0.9}" stroke="currentColor" stroke-width="5"/>`
  } else if (!half) {
    beam = `<path transform="translate(${first.x + dx} ${end}) scale(1 ${down ? -1 : 1})" d="M-.8 0C0 9 14 8 8 23C17 9 6 7 .8 0Z"/>`
  }
  return (
    beam +
    points
      .map(({ i, x, y, name, symbol }) => {
        const ledger = [98, 38, 28].filter((ly) =>
          ly === 98 ? y >= ly : y <= ly,
        )
        const marked = accents?.has(i)
        return `<g class="scored${selected === i ? ' selected' : ''}${marked ? ' marked' : ''}" data-index="${i}" transform="translate(${x} 0)"
       ${editable ? 'role="button" tabindex="0" aria-pressed="' + (selected === i) + '"' : 'role="img"'}
       aria-label="Bar ${Math.floor(i / 8) + 1}, note ${(i % 8) + 1}, ${name}${marked ? ', violet notehead' : ''}">
      <rect class="hit" x="-11" y="9" width="22" height="118" rx="6"/>
      ${ledger.map((ly) => `<path d="M-9 ${ly}h18" stroke="currentColor" stroke-width="1.4"/>`).join('')}
      <g transform="translate(-12 ${y})">${symbol}</g>
      <path d="M${dx} ${y}V${end}" stroke="currentColor" stroke-width="1.85"/>
      <ellipse transform="translate(0 ${y}) rotate(-20)" rx="6" ry="4.55"/>
      ${half ? `<ellipse class="hollow" transform="translate(0 ${y}) rotate(-26)" rx="4.8" ry="2.15"/>` : ''}
    </g>`
      })
      .join('')
  )
}

export function staff(
  notes,
  selected,
  editable,
  compact,
  { accents, freePlay } = {},
) {
  const points = notation(notes, freePlay)
  const bars = compact ? 2 : 4
  const width = headerWidth + bars * barWidth + 5
  return seq(4 / bars, (line) => {
    const start = line * bars * 8
    return `<svg viewBox="0 0 ${width} 136" fill="currentColor" role="group" aria-label="Measures ${line * bars + 1} to ${(line + 1) * bars}">
    <path class="staff-lines" d="${seq(5, (i) => `M2 ${48 + i * 10}H${width - 5}`)}"/>
    ${clef}<g transform="translate(49 48) scale(1.45)">${sharp}</g>
    ${line ? '' : `<g transform="translate(62 48)">${four}<g transform="translate(0 21)">${four}</g></g>`}
    ${seq(bars, (bar) => {
      const i = start + bar * 8
      const cursor =
        editable &&
        selected === -1 &&
        notes.length >= i &&
        notes.length < Math.min(i + 8, capacity(freePlay))
      const tie = points[i]?.duration === 0
      return `<g transform="translate(${headerWidth + bar * barWidth} 0)">
        <path d="M${barWidth} 47.5v41" stroke="currentColor" stroke-width="2.3"/>
        ${group(points.slice(i, i + 4), selected, editable, accents)}
        ${group(points.slice(i + 4, i + 8), selected, editable, accents)}
        ${tie ? `<path d="M-14 ${points[i].y - 5}q14 -13 28 0q-14 -8 -28 0"/>` : ''}
        ${cursor ? `<path class="cursor" transform="translate(${position(notes.length)} 0)" d="M-5 37h10l-5 6Z"/>` : ''}
      </g>`
    })}
    </svg>`
  })
}
