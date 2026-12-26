// Rounded pen strokes in the style of Irina's handwritten thought. Coordinates
// use a 14-unit baseline, with room below for the tails of p and g.
const letters = {
  B: [14, 'M2 1.5Q1.5 8 2 14M1 2C12 -2 15 6 3 7C14 6 16 15 2 14'],
  e: [12, 'M1.5 10Q6 10 10 8C10 3 2 4 1.5 9S6 16 10 13'],
  n: [12, 'M1.6 5.5L1.8 14C2 7 9 1 9.5 8Q9.6 12 10.5 14'],
  u: [12, 'M1.7 5Q.6 14 4 14C7 14 9 9 9.5 5Q9 11 10.3 14'],
  p: [12, 'M1.6 5.5Q2 12 1.6 19M2 9C5 2 11 4 10 9S5 15 2 13'],
  r: [10, 'M1.5 5.6L1.9 14Q3 4 8.5 5.5'],
  i: [6, 'M2.7 5.8L3 14M2.6 1L2.8 1.4'],
  g: [12, 'M10 6C5 2 0 9 2 12S8 13 10 6C9 13 13 22 2 18'],
  o: [12, 'M6.8 5C1 4 0 13 4.7 14C11 15 12 5.6 6.8 5Z'],
  s: [10, 'M8 5.8C5 3.4 -2 7.6 4.2 9.3S10 15.5 1.5 13.8'],
  t: [10, 'M5.2 1.5Q3 17 8 13.6M1 6L9 5.5'],
  O: [15, 'M8 1C1 0 -1 13 6 14C14 15 16 1.6 8 1Z'],
  f: [10, 'M4.5 14Q2 -1 9 1M1 7L8.5 6.4'],
  l: [6, 'M2.7 1Q2 10 3.4 14'],
  m: [18, 'M1.5 5.4L1.8 14C3 4 9 1 9 13.5C10 5 16 1 16 10L16.7 14'],
  w: [17, 'M1 5Q4 23 8.5 6C12 20 14 13 16 5'],
  '.': [6, 'M2.7 13.5L3 14'],
}

export const signOff = 'Been up running nonstop. Off until tomorrow.'.split(' ')

export function lettering(word) {
  let width = 0
  const strokes = [...word].map((letter, i) => {
    const [advance, d] = letters[letter]
    const x = width
    width += advance
    // Alternate the slant a little, especially for the repeated letters.
    return `<path transform="translate(${x} ${i % 2 ? 0.3 : 0}) rotate(${[1, -3, 2, -1][i % 4]} 5 10)" d="${d}"/>`
  })
  return {
    width: width * 2,
    ink: `<g transform="scale(1.84) translate(${-width / 2} ${/[pg]/.test(word) ? -10 : -8})"
      fill="none" stroke="#796467" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round">${strokes.join('')}</g>`,
  }
}
