import { glass, globeHeight, globeWidth } from './globe-outline'

// Physics coordinates match the globe's SVG viewBox. The fixed step keeps
// gravity and contact forces independent of the display refresh rate.
export const dt = 1 / 90
// Each edge has an inward unit normal. A flake fits if its center stays
// at least one radius inside every edge of the convex glass outline.
const walls = glass.map(([x, y], i) => {
  const [nextX, nextY] = glass[(i + 1) % glass.length]
  const length = Math.hypot(nextX - x, nextY - y)
  const nx = (y - nextY) / length
  const ny = (nextX - x) / length
  return { nx, ny, offset: nx * x + ny * y }
})
const capacity = 5250
const cell = 8 // largest crystal diameter, excluding its glint
const stride = Math.ceil(globeWidth / cell) + 2
const neighbours = [
  -stride - 1,
  -stride,
  -stride + 1,
  -1,
  0,
  1,
  stride - 1,
  stride,
  stride + 1,
]

export class Crystal {
  x: number
  y: number
  vx: number
  vy: number
  startX = 0
  startY = 0
  next = -1
  touching = false
  // The canvas draws at 2×, so each diameter spans a whole number of pixels.
  readonly radius = 3 + Math.round(Math.random() * 4) / 4
  phase = Math.random() * Math.PI * 2
  drag = 2.6 + Math.random() * 1.8
  tint = Math.floor(Math.random() * 5)

  constructor(x: number, y: number, index: number) {
    // Distribute the initial flurry along a narrow spiral around the pointer.
    const angle = index * 2.4
    const distance = Math.sqrt(index) * 6.3
    this.x = x + Math.cos(angle) * distance * 0.68
    this.y = y + Math.sin(angle) * distance * 1.45
    this.vx = (Math.random() - 0.5) * 88
    this.vy = -Math.random() * 175
  }
}

export class DiamondDust {
  readonly particles: Crystal[] = []
  private grid = new Int32Array(stride * (Math.ceil(globeHeight / cell) + 2))
  private time = 0
  clearing = false

  add(x: number, y: number, count = 48) {
    if (this.clearing || this.particles.length >= capacity) return false
    for (let i = 0; i < count && this.particles.length < capacity; i++) {
      const p = new Crystal(x, y, i)
      this.confine(p)
      this.particles.push(p)
    }
    return true
  }

  // In globe coordinates, the snow accelerates opposite to the moving glass.
  impulse(dx: number, dy: number) {
    for (const p of this.particles) {
      p.vx -= dx * 0.78
      p.vy -= dy * 0.78
    }
  }

  private confine(p: Crystal) {
    // Skip the wall tests for the large central area, clear of every edge.
    if (p.x >= 65 && p.x <= 455 && p.y >= 130 && p.y <= 430) return
    for (const wall of walls) {
      const distance = p.x * wall.nx + p.y * wall.ny - wall.offset
      if (distance >= p.radius) continue
      p.touching = true
      const push = p.radius - distance
      p.x += wall.nx * push
      p.y += wall.ny * push
    }
  }

  // Project overlapping pairs apart, considering only nearby particles.
  // The same particles support the pile and can be lifted again by a shake.
  private contacts() {
    this.grid.fill(-1)
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i]
      this.confine(p)
      const key =
        1 + Math.floor(p.x / cell) + (1 + Math.floor(p.y / cell)) * stride
      for (const offset of neighbours) {
        for (let j = this.grid[key + offset]; j !== -1; ) {
          const q = this.particles[j]
          j = q.next
          const dx = p.x - q.x
          const dy = p.y - q.y
          const d2 = dx * dx + dy * dy
          const distance = p.radius + q.radius
          if (d2 >= distance * distance) continue
          p.touching = q.touching = true
          if (!d2) {
            p.x += 0.1
            continue
          }
          const push = (distance / Math.sqrt(d2) - 1) * 0.5
          p.x += dx * push
          p.y += dy * push
          q.x -= dx * push
          q.y -= dy * push
        }
      }
      p.next = this.grid[key]
      this.grid[key] = i
    }
  }

  step() {
    this.time += dt
    for (const p of this.particles) {
      p.startX = p.x
      p.startY = p.y
      p.touching = false
      const drag = this.clearing ? 0.99 : 1 - p.drag * dt
      p.vx = (p.vx + 33 * Math.sin(this.time * 2 + p.phase) * dt) * drag
      p.vy = (p.vy + (this.clearing ? 1650 : 460) * dt) * drag
      p.x += p.vx * dt
      p.y += p.vy * dt
    }
    if (this.clearing) {
      // Retire shaken crystals when they leave the visible silhouette.
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i]
        if (
          walls.some(
            ({ nx, ny, offset }) => p.x * nx + p.y * ny < offset - p.radius,
          )
        ) {
          this.particles.splice(i, 1)
        }
      }
      if (!this.particles.length) this.clearing = false
      return
    }

    for (let pass = 0; pass < 3; pass++) this.contacts()
    for (const p of this.particles) {
      this.confine(p)
      // Dissipate energy at contacts. Packing new dust into a crowded spot
      // mustn't launch particles faster than the incoming collision.
      const friction = p.touching ? 0.94 : 1
      const limit = Math.max(65, Math.abs(p.vx), Math.abs(p.vy))
      p.vx = Math.min(limit, Math.max(-limit, (p.x - p.startX) / dt)) * friction
      p.vy =
        Math.min(limit, Math.max(-limit, (p.y - p.startY) / dt)) *
        (p.vy > 0 ? 1 : friction)
    }
  }
}
