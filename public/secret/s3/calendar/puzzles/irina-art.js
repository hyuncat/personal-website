import {
  adjacent,
  cameras,
  columns,
  directions,
  goal,
  pieces,
  toys,
  x,
  y,
} from './irina-board.js'
import { lettering, signOff } from './irina-lettering.js'

export const tile = 86

// Follow the exposed edges clockwise, rounding only turns in the perimeter.
const corners = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
]
function edgePoint(p, side, distance) {
  const [a, b] = corners[side]
  const [c, d] = corners[(side + 1) % 4]
  return `${(x(p) + a) * tile + (c - a) * distance} ${(y(p) + b) * tile + (d - b) * distance}`
}

export function fieldPath(positions) {
  const cells = new Set(positions)
  const radius = 14
  const joined = (p, side) => {
    const next = p + directions[side]
    return cells.has(next) && adjacent(p, next)
  }
  const visited = new Set()
  let path = ''
  for (const start of cells) {
    for (let side = 0; side < 4; side++) {
      if (visited.has(start * 4 + side) || joined(start, side)) continue
      let p = start,
        edge = side
      path += `M${edgePoint(p, edge, tile / 2)}`
      do {
        visited.add(p * 4 + edge)
        // Walk around this vertex until we find the next exposed side.
        let next = p,
          turn = (edge + 1) % 4
        while (joined(next, turn)) {
          next += directions[turn]
          turn = (turn + 3) % 4
        }
        if (turn !== edge) {
          path += `L${edgePoint(p, edge, tile - radius)}Q${edgePoint(p, edge, tile)} ${edgePoint(next, turn, radius)}`
        }
        p = next
        edge = turn
      } while (p !== start || edge !== side)
      path += 'Z'
    }
  }
  return path
}

const assets = '/secret/s3/calendar/art/irina/'
// Crops of the original furniture layer, followed by their local rectangle on the block.
const artwork = [
  [[490, 115, 67, 68, 7, 6, 72, 73]], // Irina
  [[212, 27, 163, 94, 12, 4, 148, 78]], // Shoe rack
  [
    [555, 200, 173, 91, 5, 2, 162, 85, 'slide-desk'],
    [615, 279, 49, 77, 18, 88, 49, 77],
  ], // Upper desk and chair
  [
    [646, 376, 149, 78, 6, 87, 158, 82],
    [733, 299, 49, 78, 105, 5, 48, 77],
  ], // Lower desk and chair
  [[735, 215, 74, 68, 6, 9, 74, 68]], // Office boxes
  [[379, 792, 93, 185, 3, 6, 80, 160]], // TV stand
  [[556, 807, 83, 173, 5, 6, 76, 160]], // Coffee table
  [[723, 798, 85, 194, 8, 5, 70, 162]], // Sofa
  [
    [386, 983, 82, 165, 4, 6, 78, 159],
    [477, 1057, 60, 90, 98, 90, 52, 78],
  ], // Keyboard and stool
  [[652, 1074, 139, 71, 15, 7, 142, 73]], // Bench
  [[31, 878, 196, 198, 5, 5, 162, 162]], // Bed
  [[229, 972, 53, 97, 22, 5, 42, 77]], // Nightstand
  [[305, 137, 68, 48, 9, 19, 68, 48]], // Slippers
  [[384, 121, 75, 78, 6, 5, 74, 76]], // Crumpled box
  [[39, 200, 88, 88, 3, 3, 80, 80]], // Entry coat rack
  [[39, 288, 86, 175, 3, 2, 80, 168]], // Upper tub
  [[133, 373, 75, 82, 7, 4, 72, 78]], // Litter box
  [[218, 371, 71, 87, 10, 3, 66, 80]], // Upper toilet
  [[298, 359, 85, 100, 7, 2, 72, 82]], // Upper sink
  [[39, 459, 175, 86, 3, 2, 166, 82]], // Vanity
  [[295, 460, 88, 172, 3, 2, 80, 168]], // Lower tub
  [[387, 459, 74, 83, 6, 3, 74, 81]], // Washer
  [[562, 452, 74, 95, 12, 2, 62, 82]], // Fridge
  [[639, 456, 88, 89, 3, 2, 80, 82]], // Stove
  [[726, 463, 80, 172, 4, 3, 78, 166]], // Kitchen sink
  [[47, 544, 70, 87, 10, 3, 66, 81]], // Lower toilet
  [[381, 542, 92, 178, 2, 4, 82, 164]], // Table
  [[35, 630, 172, 94, 6, 2, 160, 82]], // Clothes rail
  [[555, 633, 251, 89, 5, 2, 248, 82]], // Kitchen counter
  [[34, 724, 87, 84, 3, 4, 80, 78]], // Laundry
]
for (let i = 0; i < 7; i++) artwork.push(artwork[i % 2 ? 4 : 13])

const sprite = (
  [sx, sy, sw, sh, l, t, w, h, clip],
  source = 'irina-furniture',
) =>
  `<svg x="${l}" y="${t}" width="${w}" height="${h}" viewBox="${sx} ${sy} ${sw} ${sh}" preserveAspectRatio="none" overflow="hidden">
     <use href="#${source}" ${clip ? 'clip-path="url(#irina-desk)"' : ''}/>
   </svg>`
const rim = (id, color, opacity = 1) => `
  <filter id="${id}" x="-18%" y="-18%" width="136%" height="136%" color-interpolation-filters="sRGB">
    <feMorphology in="SourceAlpha" operator="dilate" radius="3" result="edge"/>
    <feFlood flood-color="${color}" flood-opacity="${opacity}"/>
    <feComposite in2="edge" operator="in"/>
    <feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter>`
const definitions = `<defs>
  <image id="irina-floor" href="${assets}apartment.png" width="845" height="1177"/>
  <image id="irina-furniture" href="${assets}furniture.png" width="845" height="1177"/>
  <image id="irina-toys" href="${assets}toys.png" width="421" height="168"/>
  <image id="irina-signs" href="${assets}markers.png" width="845" height="1177"/>
  <pattern id="irina-camera-body" patternUnits="userSpaceOnUse" width="86" height="86">
    ${sprite([584, 109, 32, 52, 28, 19, 30, 48])}
  </pattern>
  <pattern id="irina-camera-tip" patternUnits="userSpaceOnUse" width="86" height="86">
    ${sprite([586, 161, 26, 20, 29, 65, 28, 21])}
  </pattern>
  <filter id="irina-blank-thought">
    <feFlood flood-color="white"/>
    <feComposite in2="SourceAlpha" operator="in"/>
  </filter>
  <clipPath id="irina-spots"><rect y="210" width="845" height="967"/></clipPath>
  <clipPath id="irina-desk"><path d="M554 199H729V292H665V278H610V292H554Z"/></clipPath>
  <mask id="irina-silhouette" mask-type="alpha">
    <use href="#irina-floor"/>
  </mask>
  <pattern id="irina-stripes" patternUnits="userSpaceOnUse" width="16" height="16" patternTransform="rotate(45)">
    <rect width="16" height="16" fill="var(--camera-red)" fill-opacity="0.48"/>
    <path d="M8 0v16" stroke="var(--camera-red)" stroke-width="5"/>
  </pattern>
  <filter id="irina-camera-silhouette">
    <feMorphology in="SourceAlpha" operator="dilate" radius="4"/>
  </filter>
  <mask id="irina-camera-cutouts">
    <rect x="-8" y="-8" width="845" height="1177" fill="white"/>
    <use href="#irina-cameras" filter="url(#irina-camera-silhouette)"/>
  </mask>
  ${rim('irina-camera-rim', 'var(--camera-red)', 0.95)}
  ${rim('irina-rim', '#fffae6')}
  ${rim('irina-locked', '#ffb9a8')}
</defs>`

const at = (p) => `translate(${x(p) * tile} ${y(p) * tile})`
function piece({ name, start, cells, toy }, i) {
  const footprint = cells
    .map((k) => `M${x(k) * tile} ${y(k) * tile}h86v86h-86Z`)
    .join('')
  return `<g class="room-piece" data-piece="${i}" transform="${at(start)}" role="button" aria-label="${name}" tabindex="0" aria-describedby="room-help">
    <g class="irina-art">${toy ? sprite(toyArt[toys.indexOf(i)], 'irina-toys') : artwork[i].map((rect) => sprite(rect)).join('')}</g>
    ${
      toy
        ? `<g class="swat" pointer-events="none" aria-hidden="true">
      <path d="M-17 -18l-10 -11M0 -23l1 -16M17 -18l12 -9"/>
    </g>`
        : ''
    }
    <path class="footprint" d="${footprint}"/>
  </g>`
}
const facing = ['up', 'right', 'down', 'left']
function camera([p, ...angles], i) {
  // Paint just the two crops. A clipped <use> inside the focusable group
  // still gives it the bounding box of the entire furniture sheet.
  const tip =
    '<rect x="29" y="65" width="28" height="21" fill="url(#irina-camera-tip)"/>'
  return `<g transform="${at(p)}" class="irina-camera" data-cam="${i}" role="img" aria-label="Camera facing ${angles.map((d) => facing[d]).join(' and ')}">
   <rect class="camera-target" width="86" height="86" fill="transparent"/>
   <rect x="28" y="19" width="30" height="48" fill="url(#irina-camera-body)"/>
   <circle class="camera-led" cx="42" cy="32" r="4"/>
   <g class="camera-arrows">${angles.map((d) => `<g transform="rotate(${90 * (d - 2)} 43 43)">${tip}</g>`).join('')}</g>
  </g>`
}

// Reuse the opaque shape of the original thought, keeping the trailing dots
// round even when the paper stretches for a long word. The top camera has no
// headroom, so its thought sits to the right instead.
export function cameraThought(i) {
  const { ink, width } = lettering(signOff[i])
  const w = width + 38
  return `<g transform="${at(cameras[i][0])}">
    <g class="camera-thought">
      <g transform="translate(${i === 0 ? '151 23' : '43 -56'})">
        <g filter="url(#irina-blank-thought)">
          ${sprite([474, 29, 128, 86, -w / 2, -32, w, 64], 'irina-signs')}
        </g>
        ${ink}
      </g>
      <g fill="white" transform="${i === 0 ? 'translate(98 48) rotate(43)' : 'translate(63 -23)'}">
        <circle r="8"/><circle cx="-12" cy="12" r="6"/><circle cx="-23" cy="19" r="4.5"/>
      </g>
    </g>
  </g>`
}
const toyArt = [
  [155, 35, 100, 98, 8, 8, 70, 69],
  [270, 56, 115, 75, 4, 18, 78, 51],
]
export function itemIcon(i) {
  const { toy, name } = pieces[i]
  const art = toy
    ? sprite(toyArt[toys.indexOf(i)], 'irina-toys')
    : sprite(artwork[i][0])
  return `<svg id="found-${i}" class="found-item" role="img" aria-label="${name}" viewBox="0 0 86 ${toy ? 86 : 172}" width="28" height="28">${art}</svg>`
}
export function apartment() {
  // Keep the cat above the other blocks so the free half of her tub stays draggable.
  return `<svg id="apartment" viewBox="23 13 ${columns * tile + 32} 1150" role="group" aria-label="Arm away. Help Irina get to safety in the bedroom.">
   ${definitions}
   <use href="#irina-floor"/>
   <use href="#irina-signs" clip-path="url(#irina-spots)" pointer-events="none" aria-label="Start at the paw, finish at the flag"/>
   <g transform="translate(39 29)" id="apartment-grid">
    <g class="irina-fields" pointer-events="none" mask="url(#irina-camera-cutouts)">
      <path id="wash"/><path id="active-wash"/>
    </g>
    <g id="irina-cameras">${cameras.map(camera).join('')}</g>
    ${pieces.map(piece).slice(1).join('')}
    <g id="camera-thoughts" pointer-events="none" aria-hidden="true"></g>
    ${piece(pieces[0], 0)}
    <g id="slide-spots" pointer-events="none"></g>
    <g id="irina-thought" transform="${at(goal)}" pointer-events="none" aria-hidden="true">
      ${sprite([474, 29, 128, 109, -46, -152, 184, 157], 'irina-signs')}
    </g>
   </g>
   <g class="caught-screen" aria-hidden="true">
    <rect width="845" height="1177" fill="black" fill-opacity=".6" mask="url(#irina-silhouette)"/>
    <text x="426" y="605" text-anchor="middle">You got caught...</text>
   </g>
  </svg>`
}
