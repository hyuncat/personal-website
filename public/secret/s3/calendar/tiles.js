// The illustrated backs are already in reading order. Count stars from one.
export const picture = [8, 9, 6, 1, 2, 3, 5, 4, 7]
export const stars = [4, 3, 5, 5, 2, 3, 5, 4, 5]

// Both sheets have 271px tiles, but different margins and spacing.
const size = 271
const original = {
  width: 937,
  height: 953,
  x: [36, 335, 635],
  y: [45, 340, 643],
}
const illustrated = {
  width: 879,
  height: 882,
  x: [33, 304, 575],
  y: [33, 304, 575],
}

export function art(id, back = false, solved = true) {
  const showPicture = back && solved
  const pos = showPicture ? picture.indexOf(id) : id - 1
  const { width, height, x, y } = showPicture ? illustrated : original
  const left = (100 * x[pos % 3]) / (width - size)
  const top = (100 * y[Math.floor(pos / 3)]) / (height - size)
  const face = showPicture ? 'back illustrated' : back ? 'back' : 'front'
  return `<span aria-hidden="true" class="art ${face}" style="background-size:${(100 * width) / size}% ${(100 * height) / size}%;background-position:${left}% ${top}%"></span>`
}
