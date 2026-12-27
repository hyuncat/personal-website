import { memories } from './memories.js'
import { art, picture, stars } from './tiles.js'
import { $, clean, escapeText, fields } from './ui.js'
import touchGrass from './puzzles/touch-grass.js'
import pinball from './puzzles/pinball.js'
import tradingFours, { restoreMusicBox } from './puzzles/jazz.js'
import nineToFive, { solvedMeetings } from './puzzles/nine-to-five.js'
import happyWanderers from './puzzles/happy-wanderers.js'
import irina from './puzzles/irina.js'
import drinks from './puzzles/drinks.js'
import { arrangeTiles, tileOrder } from './puzzles/picture.js'

function watchArtwork(app) {
  const expired = $('calendar-expired')
  // Hash navigation keeps the calendar alive after the access cookie expires.
  // Check a known gated file so a single missing image isn't treated as a logout.
  let checkingAccess = false
  async function checkAccess() {
    if (checkingAccess || !expired.hidden) return
    checkingAccess = true
    try {
      const response = await fetch(import.meta.url, {
        method: 'HEAD',
        cache: 'no-store',
      })
      if (response.status === 404) expired.hidden = false
    } catch {
      // A network failure doesn't tell us whether the session expired.
    } finally {
      checkingAccess = false
    }
  }
  app.addEventListener('error', checkAccess, true)
  // CSS background images don't fire error events on their elements.
  const artPath = new URL('./art/', import.meta.url).href
  const missingArt = (entry) =>
    entry.responseStatus === 404 && entry.name.startsWith(artPath)
  let observer
  if (window.PerformanceObserver?.supportedEntryTypes?.includes('resource')) {
    observer = new PerformanceObserver((list) => {
      if (list.getEntries().some(missingArt)) checkAccess()
    })
    observer.observe({ type: 'resource' })
  }
  return () => {
    app.removeEventListener('error', checkAccess, true)
    observer?.disconnect()
  }
}

function initCalendar() {
  const app = $('calendar')
  if (!app || app.dataset.ready) return
  app.dataset.ready = 'true'
  const stopWatching = watchArtwork(app)
  const gift = $('gift')
  const tileMenu = $('tile-menu')
  const reopen = $('reopen-gift')
  const storageKey = 's3:calendar:v1'
  let state = {}
  let durable = true
  let flipping = []
  let disposePuzzle
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey))
    if (saved && typeof saved === 'object' && !Array.isArray(saved))
      state = saved
  } catch {
    durable = false
  }
  // The tile and the puzzle must agree before either is rendered.
  state[4] = restoreMusicBox(state[4])

  function save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify(state))
    } catch {
      durable = false
    }
  }

  function openGift() {
    gift.showModal()
    $('secret-input').focus()
  }
  reopen.onclick = openGift
  $('close-gift').onclick = () => gift.close()
  gift.onclick = (event) => {
    if (event.target === gift) gift.close()
  }
  gift.onclose = () => {
    $('secret-form').reset()
    $('secret-msg').textContent = ''
    $('secret-retry').hidden = true
  }

  function returnHome(tiles = [], faceUp = 0) {
    flipping = tiles
    history.replaceState(history.state, '', '#home')
    render({ faceUp })
  }

  // Only the development page renders these controls.
  const solve = $('solve-memory-tiles')
  $('reset-memory-box')?.addEventListener('click', () => {
    state = { 4: restoreMusicBox() }
    save()
    returnHome()
  })

  function home(done, faceUp) {
    // Keep any order saved by the old separate picture page.
    const board = (state[10] ??= {})
    board.order = tileOrder(board.order)
    app.innerHTML = `<div class="home">
  <h1>Memory Box</h1>
  <div class="tiles">${board.order
    .map((id) => {
      // A dev preview can flip a tile for this render without saving a solve.
      const solved = Boolean(state[id]?.done) || flipping.includes(id)
      const turned = solved && id !== faceUp
      const title = escapeText(memories[id].title)
      const front = title + (solved ? ', solved' : '')
      const back = solved
        ? `${title}, ${stars[picture.indexOf(id)]} stars`
        : 'Blank back'
      return `<a class="tile ${flipping.includes(id) ? 'flipping' : ''}" ${solved ? 'data-solved' : ''} ${turned ? 'data-back' : ''}
      data-front="${front}" data-back-label="${back}" aria-label="${turned ? back : front}"
      aria-haspopup="menu" aria-controls="tile-menu"
      aria-keyshortcuts="Space Shift+Enter Shift+F10 Shift+ArrowLeft Shift+ArrowRight Shift+ArrowUp Shift+ArrowDown"
      draggable="false" data-astro-reload href="#tile-${id}">
      ${art(id, true, solved)}${art(id)}</a>`
    })
    .join('')}</div>
  ${!durable ? '<p class="sub">This browser can only remember your progress in this tab.</p>' : ''}
 </div>`
    let prompt
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    const grid = app.querySelector('.tiles')
    arrangeTiles(grid, board.order, tileMenu, (matches, swapped) => {
      if (swapped) save()
      clearTimeout(prompt)
      const complete = done === 9 && matches
      reopen.hidden = !complete || !(board.prompted || board.done)
      if (!complete || !reopen.hidden) return
      // Let the last piece settle before covering the picture.
      const delay = flipping.length ? 1100 : 540
      prompt = setTimeout(
        () => {
          board.prompted = true
          save()
          reopen.hidden = false
          openGift()
        },
        reduced.matches ? 0 : delay,
      )
    })
    disposePuzzle = () => {
      clearTimeout(prompt)
      tileMenu.hidePopover()
    }
    flipping = []
  }

  async function render({ preview, faceUp = 0 } = {}) {
    disposePuzzle?.()
    disposePuzzle = null
    const remaining = picture.filter((id) => !state[id]?.done)
    const id = Number(location.hash.match(/^#tile-([1-9])$/)?.[1])
    const memory = memories[id]
    if (solve) {
      const last = faceUp || (remaining.length === 1 && remaining[0])
      solve.hidden = memory
        ? Boolean(state[id]?.done)
        : !remaining.length && !last
      solve.textContent = memory
        ? 'Mark this tile solved'
        : last
          ? 'Flip last tile'
          : 'Solve all but center'
      solve.onclick = () => {
        // Read the current layout at click time, after any swaps. Leave an
        // already solved center face up without erasing its saved solution.
        const center = memory || last ? 0 : state[10].order[4]
        const tiles = memory
          ? [id]
          : last
            ? [last]
            : remaining.filter((tile) => tile !== center)
        for (const tile of tiles) {
          state[tile] ??= {}
          state[tile].done = true
        }
        save()
        returnHome(tiles, center)
      }
    }
    gift.close()
    reopen.hidden = true
    window.scrollTo(0, 0)
    app.className = ''
    app.oninput = null
    if (!memory) return home(9 - remaining.length, faceUp)
    // Dev previews own their round, including any moves after the ending.
    const progress = preview ?? (state[id] ??= {})
    const saveRound = preview ? () => {} : save
    const { answer, clue, title, note, letterIndex } = memory
    const overUnder = id === 1
    const solvedLabel = overUnder ? `Solved · ${answer}` : 'Solved'
    const cheese = id === 9
    const room = id === 2 || id === 7
    const musicBox = id === 4
    const workday = id === 5
    const table = id === 8
    const showBack = (room || cheese || table) && progress.done
    const flip = () =>
      `<div class="tile flipping reveal">${art(id, true)}${art(id)}</div>`
    const reveal = () => {
      if (room || workday || table || (memory.rebus && !note)) return ''
      if (cheese) return `<span class="sr-only">${escapeText(answer)}</span>`
      if (overUnder)
        return `<figure class="over-under">
   <img src="/secret/s3/calendar/art/over-under.png" width="364" height="407" alt="One person giving the other a piggyback ride">
   <figcaption>${escapeText(note)}</figcaption>
 </figure>`
      return `<div class="note">
   ${letterIndex || memory.rebus ? '' : `<span class="tag">${escapeText(answer)}</span>`}
   ${note ? `<blockquote>${escapeText(note)}</blockquote>` : ''}
 </div>`
    }
    const header = () => `<nav>${$('calendar-back').innerHTML}
   <span class="tag">0${id} / 09</span></nav>
   <div class="hero">${preview && progress.done ? flip() : art(id, showBack)}<div><div class="tag">${progress.done ? escapeText(solvedLabel) : 'Memory Box'}</div>
   <h1>${escapeText(title)}</h1>
   ${clue ? `<p class="clue">${escapeText(clue)}</p>` : ''}</div></div>
   <section id="found" aria-live="polite">${progress.done ? reveal() : ''}</section>`
    function finishPuzzle() {
      if (progress.done) return
      progress.done = true
      if (!preview) {
        save()
        flipping = [id]
      }
      app.querySelector('.hero .art').outerHTML = flip()
      app.querySelector('.hero .tag').textContent = solvedLabel
      $('found').innerHTML = reveal()
      if ($('actions')) $('actions').hidden = true
      if (!cheese) window.scrollTo(0, 0)
    }
    function endingPreview(round) {
      const template = $('ending-preview')
      if (!template) return
      const skip = template.content.firstElementChild.cloneNode(true)
      if (preview) skip.textContent = 'Back to game'
      skip.onclick = () => render(preview ? {} : { preview: round(template) })
      app.querySelector('nav .tag').replaceWith(skip)
    }
    if (cheese) return drinks({ app, progress, header, finishPuzzle })
    if (id === 6) {
      app.className = 'wanderers-page'
      disposePuzzle = happyWanderers({
        app,
        progress,
        header,
        save: saveRound,
        finishPuzzle,
        answer,
        preview: Boolean(preview),
      })
      endingPreview(() => ({}))
      return
    }
    if (room) {
      app.className = 'boxes-page'
      const slide = id === 2 ? touchGrass : irina
      disposePuzzle = slide({
        app,
        progress,
        header,
        save: saveRound,
        finishPuzzle,
      })
      if (id === 2) {
        endingPreview(({ dataset }) => ({ moves: JSON.parse(dataset.yard) }))
        if (preview) $('restartRoom').hidden = true
      } else {
        const skip =
          $('irina-preview')?.content.firstElementChild.cloneNode(true)
        if (skip) {
          skip.onclick = () =>
            render({
              preview: { apartment: JSON.parse(skip.dataset.apartment) },
            })
          if (preview) {
            skip.textContent = 'Replay ending'
            $('restartRoom').textContent = 'Back to game'
            $('restartRoom').onclick = () => render()
          }
          app.querySelector('nav .tag').replaceWith(skip)
        }
      }
      return
    }
    if (id === 3) {
      app.className = 'solitaire-page'
      disposePuzzle = pinball({
        app,
        progress,
        header,
        save: saveRound,
        finishPuzzle,
        word: memory.rebus,
      })
      const skip =
        $('solitaire-preview')?.content.firstElementChild.cloneNode(true)
      if (skip) {
        if (preview) {
          skip.textContent = 'Back to game'
          skip.onclick = () => render()
          $('pin-restart').replaceWith(skip)
          $('pin-replay').click()
        } else {
          skip.onclick = () =>
            render({ preview: { jumps: JSON.parse(skip.dataset.jumps) } })
          app.querySelector('nav .tag').replaceWith(skip)
        }
      }
      return
    }
    if (musicBox) {
      app.className = 'music-page'
      disposePuzzle = tradingFours({
        app,
        progress,
        header,
        save: saveRound,
        finishPuzzle,
        note,
        letterIndex,
      })
      endingPreview(() => ({ done: true }))
      return
    }
    if (workday) {
      const day = nineToFive({
        progress,
        changed: saveRound,
        answer,
        onLogout: () => returnHome([id]),
      })
      app.innerHTML = `${header()}<div class="desk">${day.work}</div>`
      const skip =
        $('workday-preview')?.content.firstElementChild.cloneNode(true)
      if (skip) {
        if (preview) skip.textContent = 'Back to game'
        skip.onclick = () =>
          render(preview ? {} : { preview: solvedMeetings() })
        app.querySelector('nav .tag').replaceWith(skip)
      }
      day.setup()
      return
    }
    if (table) {
      // Only load the word list and build the move index for this puzzle.
      app.innerHTML = `${header()}<div class="desk" id="table-desk">Loading board…</div>`
      const desk = $('table-desk')
      let acrossTheTable
      try {
        const module = await import('./puzzles/across-the-table.js')
        acrossTheTable = module.default
      } catch {
        desk.textContent = 'The board couldn’t load. Refresh to try again.'
        return
      }
      if (!desk.isConnected) return
      const game = acrossTheTable({
        progress,
        changed: saveRound,
        finishPuzzle,
      })
      desk.insertAdjacentHTML(
        'beforebegin',
        `<p class="intro">${game.intro}</p>`,
      )
      desk.innerHTML = game.work
      game.setup()
      endingPreview(() => ({ done: true }))
      return
    }

    // The remaining clue has a single text answer.
    app.className = 'clue-page'
    app.innerHTML = `${header()}
  <section id="actions" ${progress.done ? 'hidden' : ''}>
   <form class="send" id="send">
    <div class="flex wrap">${fields(progress).box('guess', 'Answer', 'Your answer')}
     <button>Submit</button></div>
    <p id="message" class="msg" role="status"></p>
   </form>
  </section>`
    app.oninput = (event) => {
      if (event.target.dataset.field !== 'guess') return
      progress.guess = event.target.value
      $('message').textContent = ''
      saveRound()
    }
    $('send').onsubmit = (event) => {
      event.preventDefault()
      if (clean(progress.guess) === clean(answer)) finishPuzzle()
      else $('message').textContent = 'Try again.'
    }
  }

  // The password is checked on the server. Never save it with the puzzle inputs.
  $('secret-form').addEventListener('unlocked', () => {
    if (state[10]) {
      state[10].done = true
      save()
    }
  })

  window.addEventListener('hashchange', render)
  document.addEventListener(
    'astro:before-swap',
    () => {
      stopWatching()
      disposePuzzle?.()
      window.removeEventListener('hashchange', render)
    },
    { once: true },
  )
  // Use the existing disposable preview round to review the new 10 AM
  // exercise even if this browser has already finished the original call.
  if (
    $('workday-preview') &&
    location.hash === '#tile-5' &&
    new URLSearchParams(location.search).get('preview') === 'winston'
  ) {
    const schedule = solvedMeetings().schedule.map((id) =>
      id === 'chess' ? id : null,
    )
    render({ preview: { schedule } })
    app.querySelector('.appointment[data-guest="chess"] + .start-call').click()
  } else render()
}

// The shared layout can restore this page without reloading its modules.
document.addEventListener('astro:page-load', initCalendar)
initCalendar()
