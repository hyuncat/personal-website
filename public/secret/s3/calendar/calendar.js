import { memories } from './memories.js'
import { art, picture, stars } from './tiles.js'
import { $, clean, escapeText, fields } from './ui.js'
import touchGrass from './puzzles/touch-grass.js'
import pinball from './puzzles/pinball.js'
import tradingFours, { restoreMusicBox } from './puzzles/jazz.js'
import nineToFive, { solvedMeetings } from './puzzles/nine-to-five.js'
import happyWanderers from './puzzles/happy-wanderers.js'
import irina from './puzzles/irina.js'
import acrossTheTable from './puzzles/across-the-table.js'
import drinks from './puzzles/drinks.js'
import { arrangeTiles, tileOrder } from './puzzles/picture.js'

// A memory without a board needs only its clue and answer in memories.js.
const puzzles = {
  5: nineToFive,
  8: acrossTheTable,
}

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

  // Only the development page renders these controls.
  const solve = $('solve-memory-tiles')
  function devHome(tiles = [], faceUp = 0) {
    flipping = tiles
    save()
    history.replaceState(history.state, '', '#home')
    render({ faceUp })
  }

  $('reset-memory-box')?.addEventListener('click', () => {
    state = { 4: restoreMusicBox() }
    devHome()
  })

  function home(done, faceUp) {
    // Keep any order saved by the old separate picture page.
    const board = (state[10] ??= {})
    board.order = tileOrder(board.order)
    app.innerHTML = `<div class="home">
  <h1>Memory Box</h1>
  <div class="tiles">${board.order
    .map((id) => {
      const solved = Boolean(state[id]?.done)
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

  function render({ preview, faceUp = 0 } = {}) {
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
        devHome(tiles, center)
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
    const showBack = (room || cheese) && progress.done
    const reveal = () => {
      if (room) return ''
      if (cheese) return `<span class="sr-only">${escapeText(answer)}</span>`
      if (overUnder)
        return `<figure class="over-under">
   <img src="/secret/s3/calendar/art/over-under.png" width="364" height="407" alt="One person giving the other a piggyback ride">
   <figcaption>${escapeText(note)}</figcaption>
 </figure>`
      return `<div class="note">
   ${letterIndex || memory.rebus ? '' : `<span class="tag">${escapeText(answer)}</span>`}
   ${note ? `<blockquote>${escapeText(note)}</blockquote>` : ''}
   ${musicBox ? '' : '<a class="btn" data-astro-reload href="#home">Back to the tiles →</a>'}
 </div>`
    }
    const header = () => `<nav>${$('calendar-back').innerHTML}
   <span class="tag">0${id} / 09</span></nav>
   <div class="hero">${art(id, showBack)}<div><div class="tag">${progress.done ? escapeText(solvedLabel) : 'Memory Box'}</div>
   <h1>${escapeText(title)}</h1>
   ${clue ? `<p class="clue">${escapeText(clue)}</p>` : ''}</div></div>
   <section id="found" aria-live="polite">${progress.done ? reveal() : ''}</section>`
    function freeze() {
      for (const el of app.querySelectorAll(
        '.desk input,.desk select,.desk button',
      ))
        el.disabled = true
      app.querySelector('.hero .tag').textContent = solvedLabel
    }
    function finishPuzzle() {
      if (progress.done) return
      progress.done = true
      if (!preview) {
        save()
        flipping = [id]
      }
      app.querySelector('.hero .art').outerHTML =
        `<div class="tile flipping reveal">${art(id, true)}${art(id)}</div>`
      freeze()
      $('found').innerHTML = reveal()
      if (!room) $('actions').hidden = true
      if (!cheese) window.scrollTo(0, 0)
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
      const skip =
        $('wanderers-preview')?.content.firstElementChild.cloneNode(true)
      if (skip) {
        if (preview) skip.textContent = 'Back to puzzle'
        skip.onclick = () => render(preview ? {} : { preview: {} })
        app.querySelector('nav .tag').replaceWith(skip)
      }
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
      if (id === 7) {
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
        save,
        finishPuzzle,
        note,
        letterIndex,
      })
      return
    }
    function changed() {
      saveRound()
      if ($('message')) $('message').textContent = ''
      if ($('status')) $('status').textContent = ''
    }
    const inputs = fields(progress)
    const puzzle = puzzles[id]?.({ progress, changed, answer, ...inputs })
    if (!puzzle) app.className = 'clue-page'
    const controls =
      puzzle?.controls ??
      '<button class="quiet" id="check" type="button">Check my work</button>'
    const placeholder = puzzle
      ? answer
          .split(' ')
          .map((w) => '·'.repeat(w.length))
          .join('   ')
      : 'Your answer'
    app.innerHTML = `${header()}
  ${
    puzzle
      ? `${puzzle.intro ? `<p class="intro">${puzzle.intro}</p>` : ''}
   <div>${puzzle.rules}</div><div class="desk">${puzzle.work}</div>`
      : ''
  }
  <section id="actions" ${progress.done ? 'hidden' : ''}>
   ${puzzle ? `${controls} <span id="status" class="sub" role="status"></span>` : ''}
   <form class="send" id="send">
    ${puzzle ? `<div class="tag">${puzzle.prompt ?? 'What did you find?'}</div>` : ''}
    <div class="flex wrap">${puzzle?.answerField?.(inputs.box) ?? inputs.box('guess', 'Answer', placeholder)}
     <button>${escapeText(puzzle?.submitLabel ?? 'Submit')}</button></div>
    <p id="message" class="msg" role="status"></p>
   </form>
  </section>`
    const feedback = () =>
      app.querySelector('[aria-invalid]')
        ? 'Revisit the marked entries.'
        : 'Some pieces are missing or out of place.'
    if (puzzle && $('check'))
      $('check').onclick = () => {
        $('status').textContent = puzzle.verify()
          ? 'All the pieces fit.'
          : feedback()
      }
    app.oninput = (event) => {
      const key = event.target.dataset.field
      if (!key) return
      progress[key] = event.target.value
      if (key !== 'guess') {
        for (const field of app.querySelectorAll('[aria-invalid]'))
          field.removeAttribute('aria-invalid')
        puzzle?.onInput?.()
      }
      changed()
    }
    $('send').onsubmit = (event) => {
      event.preventDefault()
      if (puzzle && !puzzle.verify()) {
        $('message').textContent =
          'Finish the puzzle above first. ' + feedback()
        return
      }
      if (clean(progress.guess) !== clean(answer)) {
        $('message').textContent = puzzle
          ? 'Your work checks out. Try reading it another way.'
          : 'Try again.'
        return
      }
      finishPuzzle()
    }
    puzzle?.setup?.()
    if (id === 5) {
      const skip =
        $('workday-preview')?.content.firstElementChild.cloneNode(true)
      if (skip) {
        app.querySelector('nav .tag').replaceWith(skip)
        if (preview) {
          skip.textContent = 'Back to game'
          skip.onclick = () => render()
          puzzle.focusPassword()
        } else {
          skip.onclick = () => render({ preview: solvedMeetings() })
        }
      }
    }
    if (progress.done) freeze()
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
  render()
}

// The shared layout can restore this page without reloading its modules.
document.addEventListener('astro:page-load', initCalendar)
initCalendar()
