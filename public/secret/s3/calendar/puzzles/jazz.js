import { $ } from '../ui.js'
import { instruments } from './instruments.js'
import { capacity, keys, matches, melody, staff } from './score.js'

const voices = ['Piano', 'Guitar', 'Flute', 'Violin']
const icon = (d) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`

// Lucide's Key, with its circular bow drawn in the same path.
const clueKey = icon(
  'm15.5 7.5l2.3 2.3a1 1 0 0 0 1.4 0l2.1-2.1a1 1 0 0 0 0-1.4L19 4m2-2l-9.6 9.6M13 15.5a5.5 5.5 0 1 1-11 0a5.5 5.5 0 1 1 11 0Z',
)

const keyboard = keys
  .map(
    ({ pitch, name, step, sharp }) =>
      `<button type="button" aria-label="${name}" title="${name}" data-pitch="${pitch}" style="--step:${step}" class="${sharp ? 'black' : 'white'}">${sharp ? '' : name[0] + (name[0] === 'C' ? '<sub>' + name[1] + '</sub>' : '')}</button>`,
  )
  .join('')

const playLabel = (playing, box = false) =>
  playing
    ? icon('M6 6h12v12H6z') + 'Stop'
    : icon('M6 4l13 8-13 8z') + (box ? 'Wind it up' : 'Play')

// The score and the message share the same order, including both tied notes.
// Each group of pins has one hole per letter in the corresponding word.
export function linerNotes(note, letterIndex) {
  const words = note.split(/\s+/)
  const pins = new Map()
  for (const [number, ...places] of letterIndex) {
    const i = number - 1
    pins.set(
      i,
      Array.from(words[i], (_, j) => places.includes(j + 1)),
    )
  }
  return pins
}

function pinStrip(pins) {
  const groups = Array.from(pins.values(), (holes) => {
    const pattern = holes.map((on) => (on ? 'filled' : 'open')).join(', ')
    const dots = holes
      .map((on) => `<i${on ? ' class="filled"' : ''}></i>`)
      .join('')
    return `<span role="img" aria-label="${pattern}">${dots}</span>`
  })
  return `<div class="pin-strip">${groups.join('')}</div>`
}

function readNotes(notes, freePlay = false) {
  return Array.isArray(notes) &&
    notes.length <= capacity(freePlay) &&
    notes.every((n) => Number.isInteger(n) && n >= 60 && n <= 84)
    ? notes
    : []
}

export function restoreMusicBox(saved) {
  // Older saves could record a win just by opening a matching score.
  // Keep unfinished work, but start those scores over without giving away the answer.
  const done = saved?.version === 2 && saved.done === true
  const notes = readNotes(saved?.notes)
  return {
    version: 2,
    done,
    notes: !done && matches(notes) ? [] : notes,
    instrument: saved?.instrument,
    draft: readNotes(saved?.draft, true),
  }
}

export default function tradingFours({
  app,
  progress,
  header,
  save,
  finishPuzzle,
  note,
  letterIndex,
}) {
  const compact = matchMedia('(max-width: 600px)')
  const audio = instruments((message) => {
    $('sound-error').textContent = message
  })
  let notes = progress.done ? melody : progress.notes
  let mode = progress.done ? 'box' : 'puzzle'
  let voice = Math.max(0, voices.indexOf(progress.instrument))
  let selected = -1
  let playing = null
  const history = []
  const pins = linerNotes(note, letterIndex)

  app.innerHTML = `${header()}
  <div id="actions" ${mode === 'box' ? 'hidden' : ''}>
    <p class="intro">${clueKey}Early fruit of a pretense</p>
  </div>
  <div class="piano">
    <div class="paper">
      <div id="score" role="group" aria-label="G major, four-four time, treble clef"></div>
    </div>
    <div class="piano-controls">
      <button id="listen" type="button">${playLabel(false)}</button>
      <div class="voice">
        <button id="prev-voice" type="button" aria-label="Previous instrument">${icon('M15 5l-7 7 7 7')}</button>
        <span id="voice" aria-live="polite"></span>
        <button id="next-voice" type="button" aria-label="Next instrument">${icon('M9 5l7 7-7 7')}</button>
      </div>
      <div id="edits">
        <button id="undo-note" type="button" aria-label="Undo" title="Undo">${icon('M9 5l-6 6 6 6M3 11h10q8 0 8 8')}</button>
        <button id="clear-score" type="button" aria-label="Clear score" title="Clear score">${icon('M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7')}</button>
      </div>
    </div>
    <div id="piano-keys" role="group" aria-label="Piano keyboard, C4 through C6">${keyboard}</div>
  </div>
  <div class="sub" id="music-status" role="status"></div>
  <div id="sound-error" role="alert"></div>`
  const score = $('score')
  const piano = $('piano-keys')
  const listen = $('listen')

  function draw() {
    const inBox = mode === 'box'
    score.innerHTML = staff(notes, selected, !inBox, compact.matches, {
      accents: inBox ? pins : null,
      freePlay: mode === 'free',
    })
    listen.disabled = !notes.length
    if (mode !== 'puzzle') {
      $('wind').disabled = !notes.length
      $('back-to-score').textContent = inBox ? 'Play again' : 'Box'
    }
    $('undo-note').disabled = !notes.length && !history.length
    $('clear-score').disabled = !notes.length
    $('edits').hidden = inBox
    $('music-status').textContent =
      mode === 'puzzle' && notes.length === melody.length && selected === -1
        ? 'Not quite. Tap a note to change it.'
        : ''
  }

  function light(index) {
    app
      .querySelectorAll('.sounding')
      .forEach((el) => el.classList.remove('sounding'))
    if (index < 0) return
    score.querySelector(`[data-index="${index}"]`).classList.add('sounding')
    piano
      .querySelector(`[data-pitch="${notes[index]}"]`)
      .classList.add('sounding')
  }

  function stop() {
    if (!playing) return
    audio.stop()
    playing.innerHTML = playLabel(false, playing !== listen)
    playing = null
    light(-1)
  }

  function playback(button) {
    const wasPlaying = playing === button
    stop()
    if (wasPlaying) return
    playing = button
    const box = button !== listen
    playing.innerHTML = playLabel(true)
    audio.play(box ? 'box' : voices[voice].toLowerCase(), notes, {
      freePlay: mode === 'free',
      follow(i) {
        if (i === -1) stop()
        else light(i)
      },
    })
  }

  function showBox() {
    const card = $('found').querySelector('.note')
    const letter = document.createElement('div')
    letter.append(...card.childNodes)
    letter.insertAdjacentHTML('afterbegin', pinStrip(pins))
    card.append(letter)
    card.insertAdjacentHTML(
      'afterbegin',
      `
      <div class="music-box">
        <img src="/secret/s3/calendar/art/music-box.png" alt="An open lavender music box with a picture inside the lid" width="227" height="254">
        <div><div class="tag">Music box unlocked</div>
          <h2>For Lovers <span>by Lamp</span></h2>
          <div class="box-controls">
            <button type="button" id="wind">${playLabel(false, true)}</button>
            <button type="button" id="back-to-score"></button>
          </div>
        </div>
      </div>`,
    )
    $('wind').onclick = () => playback($('wind'))
    $('back-to-score').onclick = () => {
      stop()
      selected = -1
      const freePlay = mode === 'box'
      mode = freePlay ? 'free' : 'box'
      notes = freePlay ? readNotes(progress.draft, true) : melody
      letter.hidden = freePlay
      draw()
    }
    audio.prepare('box')
  }

  function update(next) {
    stop()
    selected = -1
    notes = next
    if (mode === 'free') progress.draft = notes
    else progress.notes = notes

    if (mode === 'puzzle' && matches(notes)) {
      mode = 'box'
      history.length = 0
      finishPuzzle()
      showBox()
    } else {
      save()
    }
    draw()
  }

  function edit(next) {
    history.push(notes)
    update(next)
  }

  function strike(key) {
    stop()
    const pitch = Number(key.dataset.pitch)
    const i = selected < 0 ? notes.length : selected
    audio.play(voices[voice].toLowerCase(), [pitch], {
      sustain: mode !== 'free' && i === melody.length - 1,
    })
    if (mode === 'box' || i === capacity(mode === 'free')) return
    const next = notes.slice()
    next[i] = pitch
    edit(next)
  }

  function choose(event) {
    const note = event.target.closest('[data-index]')
    if (!note || mode === 'box') return
    stop()
    const i = Number(note.dataset.index)
    selected = i === selected ? -1 : i
    draw()
    if (event.type === 'keydown') {
      piano.querySelector(`[data-pitch="${notes[i]}"]`).focus()
    }
  }
  score.onclick = choose
  score.onkeydown = (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      choose(e)
    }
  }

  // A mouse press activates audio immediately. Touch browsers allow audio
  // on release, and a keyboard-activated click has no pointer event.
  piano.onpointerdown = piano.onpointerup = (e) => {
    if (e.type !== (e.pointerType === 'mouse' ? 'pointerdown' : 'pointerup'))
      return
    const key = e.target.closest('button')
    if (key && e.button === 0) strike(key)
  }
  piano.onclick = (e) => {
    const key = e.target.closest('button')
    if (key && !e.detail) strike(key)
  }
  piano.onkeydown = (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      const key =
        e.key === 'ArrowLeft'
          ? e.target.previousElementSibling
          : e.target.nextElementSibling
      key?.focus()
    }
  }

  function instrument(delta) {
    stop()
    voice = (voice + delta + voices.length) % voices.length
    const name = voices[voice]
    $('voice').textContent = name
    audio.prepare(name.toLowerCase())
    if (delta) {
      progress.instrument = name
      save()
    }
  }
  $('prev-voice').onclick = () => instrument(-1)
  $('next-voice').onclick = () => instrument(1)
  listen.onclick = () => playback(listen)
  $('undo-note').onclick = () => update(history.pop() ?? notes.slice(0, -1))
  $('clear-score').onclick = () => edit([])

  instrument(0)
  if (mode === 'box') showBox()
  draw()
  compact.addEventListener('change', draw)
  return () => {
    compact.removeEventListener('change', draw)
    audio.dispose()
  }
}
