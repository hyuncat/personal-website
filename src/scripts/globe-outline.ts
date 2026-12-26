// Coordinates in globe.png, clockwise around the glass and back along the
// front edge of the plate. Use the same outline for clipping and collisions.
export const globeWidth = 514
export const globeHeight = 492
type Point = readonly [number, number]

export const rim: Point[] = [
  [36, 427],
  [18, 346],
  [15, 313],
  [16, 247],
  [22, 203],
  [32, 170],
  [44, 144],
  [59, 120],
  [70, 106],
  [111, 70],
  [160, 44],
  [185, 35],
  [223, 27],
  [281, 28],
  [305, 31],
  [363, 44],
  [406, 60],
  [426, 74],
  [439, 87],
  [458, 111],
  [469, 128],
  [487, 167],
  [492, 182],
  [499, 220],
  [505, 268],
  [505, 303],
  [502, 340],
  [493, 387],
  [482, 420],
]

export const glass: Point[] = [
  ...rim,
  [474, 434],
  [465, 440],
  [420, 448],
  [345, 454],
  [220, 455],
  [135, 450],
  [90, 444],
  [60, 438],
  [45, 433],
]
