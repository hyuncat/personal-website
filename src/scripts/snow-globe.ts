import { type Crystal, DiamondDust, dt } from './diamond-dust'
import { globeHeight, globeWidth } from './globe-outline'

// Only the small ice crystal occupies space, both in flight and at rest.
function crystalSprite(tint: string) {
  const tile = document.createElement('canvas')
  tile.width = tile.height = 8
  const pen = tile.getContext('2d')!
  pen.fillStyle = tint
  pen.globalAlpha = 0.45
  pen.fillRect(0, 1, 8, 6)
  pen.fillRect(1, 0, 6, 8)
  pen.globalAlpha = 1
  pen.fillRect(0, 2, 8, 4)
  pen.fillRect(2, 0, 4, 8)
  pen.fillStyle = 'rgba(255, 255, 255, 0.18)'
  pen.fillRect(3, 1, 2, 6)
  pen.fillRect(2, 3, 4, 2)
  return tile
}

export function initSnowGlobe() {
  const globe = document.querySelector<HTMLElement>('#snow-globe')
  const glass = globe?.querySelector<HTMLElement>('.glass')
  const card = globe?.querySelector<HTMLButtonElement>('#snow-card')
  const grip = globe?.querySelector<HTMLButtonElement>('#shake')
  const canvas = globe?.querySelector('canvas')
  if (!globe || !glass || !card || !grip || !canvas) return

  const ctx = canvas.getContext('2d')!
  ctx.setTransform(2, 0, 0, 2, 0, 0)
  ctx.imageSmoothingEnabled = false
  const sprites = ['#cddde1', '#dae4e6', '#d9e2df', '#d1dfe4', '#dae6e7'].map(
    crystalSprite,
  )
  const glints = new Map<Crystal, HTMLElement>()
  let glintTimer: number
  let idle = true
  const dust = new DiamondDust()
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let frame = 0
  let last = 0
  let remainder = 0
  let awakeUntil = 0
  let held: { id: number; x: number; y: number; next: number } | null = null
  let snap: Animation | undefined

  // A glint follows one particle without changing its size, color or contacts.
  // Once the pile settles the browser can fade it without redrawing the snow.
  const twinkle = () => {
    const particles = dust.particles
    if (!particles.length || reduced.matches || dust.clearing) return
    const airborne = particles.filter((p) => p.vy * p.vy + p.vx * p.vx > 1600)
    // A shower can have several overlapping flashes. Keep the occasional
    // single, dimmer twinkle once the crystals have settled.
    const flying = airborne.length > 0
    idle = !flying
    const candidates = flying ? airborne : particles
    const limit = flying ? Math.min(28, Math.ceil(airborne.length / 3)) : 1
    const batch = Math.min(
      limit - glints.size,
      flying ? 2 + Math.floor(airborne.length / 80) : 1,
    )
    for (let i = 0; i < batch; i++) {
      const p = candidates[Math.floor(Math.random() * candidates.length)]
      if (glints.has(p)) continue
      const light = document.createElement('span')
      light.className = 'glint'
      light.setAttribute('aria-hidden', 'true')
      if (flying) {
        light.style.width = 3.3 + Math.random() * 1.9 + '%'
        light.style.backgroundColor = Math.random() < 0.7 ? 'white' : '#fff5cc'
      }
      glints.set(p, light)
      glass.append(light)
      positionGlint(light, p)
      const brightness = flying ? 1 : 0.6
      light.animate(
        { opacity: [0, brightness, brightness, 0], scale: [0.4, 1, 0.4] },
        {
          duration: flying ? 480 + Math.random() * 240 : 720,
          easing: 'ease-in-out',
          fill: 'both',
        },
      ).onfinish = () => {
        glints.delete(p)
        light.remove()
      }
    }
    glintTimer = window.setTimeout(
      twinkle,
      flying ? 50 + Math.random() * 40 : 1600 + Math.random() * 2600,
    )
  }

  function positionGlint(light: HTMLElement, p: Crystal) {
    light.style.left = (100 * p.x) / globeWidth + '%'
    light.style.top = (100 * p.y) / globeHeight + '%'
  }

  function draw() {
    ctx.clearRect(0, 0, globeWidth, globeHeight)
    for (const p of dust.particles) {
      const size = 2 * p.radius
      const x = Math.round((p.x - p.radius) * 2) / 2
      const y = Math.round((p.y - p.radius) * 2) / 2
      ctx.drawImage(sprites[p.tint], x, y, size, size)
    }
    glints.forEach((light, p) => {
      if (dust.clearing || !dust.particles.length) {
        light.remove()
        glints.delete(p)
      } else positionGlint(light, p)
    })
  }

  function tick(now: number) {
    frame = 0
    remainder += Math.max(0, Math.min(0.05, (now - last) / 1000))
    last = now
    while (remainder >= dt) {
      dust.step()
      remainder -= dt
    }
    // Keep the initial tap a single burst, then feed a few crystals at a time.
    if (held && now >= held.next) {
      held.next = now + 40
      if (document.elementFromPoint(held.x, held.y) === card) {
        const [x, y] = coordinates(held.x, held.y)
        if (dust.add(x, reduced.matches ? 435 : y, 3)) {
          awakeUntil = now + 7000
          if (idle && !reduced.matches) {
            clearTimeout(glintTimer)
            twinkle()
          }
        } else held = null
      }
    }
    draw()
    if (dust.clearing || (dust.particles.length && (held || now < awakeUntil)))
      frame = requestAnimationFrame(tick)
  }

  function wake() {
    const now = performance.now()
    awakeUntil = now + 7000
    if (!frame) {
      last = now
      frame = requestAnimationFrame(tick)
    }
  }

  function snow(x: number, y: number) {
    dust.add(x, reduced.matches ? 435 : y)
    draw()
    clearTimeout(glintTimer)
    twinkle()
    wake()
  }

  const coordinates = (clientX: number, clientY: number) => {
    const rect = card.getBoundingClientRect()
    return [
      ((clientX - rect.left) * globeWidth) / rect.width,
      ((clientY - rect.top) * globeHeight) / rect.height,
    ] as const
  }

  card.onpointerdown = (event) => {
    if (!event.isPrimary || event.button !== 0) return
    card.setPointerCapture(event.pointerId)
    held = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      next: performance.now() + 180,
    }
    snow(...coordinates(held.x, held.y))
  }
  card.onpointermove = (event) => {
    if (held?.id !== event.pointerId) return
    held.x = event.clientX
    held.y = event.clientY
  }
  card.onlostpointercapture =
    card.onpointercancel =
    card.onpointerup =
      (event) => {
        if (event.pointerId === held?.id) held = null
      }
  card.onclick = (event) => {
    if (!event.detail) snow(globeWidth / 2, 130)
  }

  // A fixed-position globe follows the pointer without shifting the letter.
  // Double-click the rim or base, or press Escape, to put it back.
  const home = () => {
    snap?.cancel()
    globe.classList.remove('moved')
    globe.style.width = ''
    globe.style.translate = ''
  }

  grip.onpointerdown = (event) => {
    if (!event.isPrimary || event.button !== 0) return
    const box = globe.getBoundingClientRect()
    snap?.cancel()
    grip.setPointerCapture(event.pointerId)
    let previous = event
    let vx = 0
    let vy = 0
    let stop: number
    let travelled = 0
    let agitation = 0

    function transfer(nextX: number, nextY: number) {
      dust.impulse(nextX - vx, nextY - vy)
      vx = nextX
      vy = nextY
      wake()
    }

    grip.onpointermove = (move) => {
      if (move.pointerId !== event.pointerId) return
      const x = box.left + move.clientX - event.clientX
      const y = box.top + move.clientY - event.clientY
      globe.style.width = box.width + 'px'
      globe.classList.add('moved')
      globe.style.translate = `${x}px ${y}px`

      // Convert changes in screen velocity to impulses in the glass's frame.
      const scale =
        ((globeWidth / box.width) * 1000) /
        Math.max(8, move.timeStamp - previous.timeStamp)
      const dx = (move.clientX - previous.clientX) * scale
      const dy = (move.clientY - previous.clientY) * scale
      const limit = Math.max(1, Math.hypot(dx, dy) / 1100)
      // Only a vigorous back-and-forth in this drag can clear the pile.
      // Subtract the net displacement so a long trip across the page is safe.
      travelled += Math.hypot(
        move.clientX - previous.clientX,
        move.clientY - previous.clientY,
      )
      const direct = Math.hypot(x - box.left, y - box.top)
      const impulse = Math.hypot(dx / limit - vx, dy / limit - vy)
      agitation *= Math.exp((previous.timeStamp - move.timeStamp) / 700)
      agitation += Math.min(1, Math.max(0, impulse - 120) / 700)
      if (travelled - direct > box.width * 0.25 && agitation > 2.8) {
        dust.clearing = true
      }
      transfer(dx / limit, dy / limit)
      previous = move
      clearTimeout(stop)
      stop = window.setTimeout(() => transfer(0, 0), 65)
    }
    grip.onlostpointercapture = () => {
      clearTimeout(stop)
      transfer(0, 0)
      grip.onpointermove = null
      if (!globe.classList.contains('moved')) return
      // The wrapper stays in the original slot even when the globe is fixed.
      const slot = globe.parentElement!.getBoundingClientRect()
      const dropped = globe.getBoundingClientRect()
      const dx = dropped.left - slot.left
      const dy = dropped.top - slot.top
      if (Math.hypot(dx, dy) > slot.width * 0.12) return
      home()
      if (!reduced.matches) {
        snap = globe.animate(
          [{ translate: `${dx}px ${dy}px` }, { translate: '0px 0px' }],
          { duration: 220, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' },
        )
      }
    }
  }

  grip.ondblclick = home
  grip.onclick = (event) => {
    if (event.detail) return
    dust.clearing = true
    wake()
  }

  const events = new AbortController()
  window.addEventListener(
    'blur',
    () => {
      held = null
    },
    events,
  )
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.key === 'Escape') home()
    },
    events,
  )
  window.addEventListener('resize', home, events)
  document.addEventListener(
    'astro:before-swap',
    () => {
      held = null
      clearTimeout(glintTimer)
      cancelAnimationFrame(frame)
      events.abort()
    },
    { once: true },
  )
}
