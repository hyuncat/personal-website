// The flagged words have one extra letter each. Their initials are a second
// nod to the picture, independent of the order in which Jeff edits the draft.
export function welcomeDoc() {
  const typo = (word) => `<button type="button" class="typo">${word}</button>`
  return `<div class="welcome-doc">
    <div class="memo">
      <strong>Welcome aboard, Jeff!</strong>
      <p>Grab a ${typo('conffee')} in the ${typo('haell')}. Pick a mug, white or black.</p>
      <p>For ${typo('ervery')} review, we ${typo('sidt')} face to face. Whoever has the white mug ${typo('stamrts')}. Tap the ${typo('colock')} when you’re done talking.</p>
      <p>To ${typo('levave')} early, turn your mug ${typo('upeside')} down. HR assures me this is not a legally ${typo('binsding')} resignation.</p>
      <span>— Winston</span>
    </div>
    <div class="edit-bar">
      <div class="edit-status" role="status"></div>
      <div class="edit-letters" role="group" aria-label="Suggest a deletion"></div>
    </div>
  </div>`
}

export function connectEditor(call, progress, changed) {
  const doc = call.querySelector('.welcome-doc')
  if (!doc) return
  const words = [...doc.querySelectorAll('.typo')]
  const originals = words.map((button) => button.textContent)
  const status = doc.querySelector('.edit-status')
  const letters = doc.querySelector('.edit-letters')
  const cuts = originals.map((word, i) => {
    const saved = progress.memoCuts?.[i]
    return Number.isInteger(saved) && saved >= 0 && saved < word.length
      ? saved
      : null
  })
  let active = cuts.indexOf(null)

  function draw() {
    words.forEach((button, i) => {
      const word = originals[i]
      const cut = cuts[i]
      button.setAttribute('aria-pressed', String(i === active))
      button.setAttribute(
        'aria-label',
        cut === null
          ? `Check spelling, ${word}`
          : `${word.slice(0, cut) + word.slice(cut + 1)}, deleted ${word[cut]}`,
      )
      button.innerHTML =
        cut === null
          ? word
          : `${word.slice(0, cut)}<del>${word[cut]}</del>${word.slice(cut + 1)}`
    })
    const word = originals[active]
    status.textContent = word
      ? 'Delete a letter'
      : `${words.length} suggested edits`
    letters.innerHTML = word
      ? [...word]
          .map(
            (letter, i) =>
              `<button type="button" aria-pressed="${cuts[active] === i}" aria-label="${letter}, letter ${i + 1} of ${word}">${letter}</button>`,
          )
          .join('')
      : ''
  }

  words.forEach((button, i) => {
    button.onclick = (event) => {
      active = i
      draw()
      if (!event.detail) letters.firstElementChild.focus()
    }
  })
  letters.onclick = (event) => {
    const index = [...letters.children].indexOf(event.target)
    if (index < 0) return
    const edited = words[active]
    if (cuts[active] === index) cuts[active] = null
    else {
      cuts[active] = index
      active = cuts.indexOf(null)
    }
    progress.memoCuts = cuts
    draw()
    if (!event.detail) (letters.firstElementChild ?? edited).focus()
    changed()
  }
  draw()
}
