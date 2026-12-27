// Each row is a rehearsal. The three shares add up to the room charge.
const totals = [44, 24, 31, 26, 40, 11, 44, 31, 29]
const amounts = (word) => [...word].map((letter) => letter.charCodeAt(0) - 64)
const rod = amounts('REARRANGE')
const jon = amounts('GREENEYES')

export function ledger() {
  return `<table class="ledger" aria-label="Rehearsal room split in dollars">
    <thead>
      <tr aria-hidden="true"><th></th><th>A</th><th>B</th><th>C</th><th>D</th></tr>
      <tr><th>1</th><th scope="col">Total</th><th scope="col">Rod</th><th scope="col">Jon</th><th scope="col">Jeff</th></tr>
    </thead>
    <tbody>${totals
      .map(
        (total, i) => `<tr>
      <th scope="row">${i + 2}</th><td>${total}</td><td>${rod[i]}</td>
      <td><input aria-label="Jon, rehearsal ${i + 1}, dollars" inputmode="numeric"
        maxlength="2" autocomplete="off" enterkeyhint="next"></td>
      <td class="balance"></td>
    </tr>`,
      )
      .join('')}</tbody>
  </table>`
}

export function splitPayments(entries) {
  return totals.map((total, i) => {
    const value = entries[i]
    return value == null || value === '' ? null : total - rod[i] - Number(value)
  })
}

export function jonSettled(entries = []) {
  return jon.every((amount, i) => Number(entries[i]) === amount)
}

export function connectLedger(call, progress, changed, setReady, completed) {
  const table = call.querySelector('.ledger')
  if (!table) return
  const inputs = [...table.querySelectorAll('input')]
  const balances = table.querySelectorAll('.balance')
  const reply = call.querySelector('#call-answer')
  const feedback = call.querySelector('#call-feedback')
  const pattern = reply.placeholder

  function update(entries) {
    const shares = splitPayments(entries)
    const ready = jonSettled(entries)
    table.classList.toggle('settled', ready)
    balances.forEach((cell, i) => {
      cell.textContent = shares[i] ?? ''
    })
    setReady(ready)
    reply.placeholder = ready ? pattern : 'Reply to Rod'
    feedback.textContent =
      !ready && entries.every(Boolean) ? 'Check Jon’s column.' : ''
  }

  const savedEntries =
    completed && !jonSettled(progress.rehearsal) ? jon : progress.rehearsal
  const entries = inputs.map((input, i) => {
    const saved = savedEntries?.[i] ?? ''
    input.value = /^\d{1,2}$/.test(saved) ? saved : ''
    input.oninput = () => {
      input.value = input.value.replace(/\D/g, '')
      entries[i] = input.value
      progress.rehearsal = entries
      update(entries)
      changed()
    }
    input.onkeydown = (event) => {
      if (!['Enter', 'ArrowUp', 'ArrowDown'].includes(event.key)) return
      event.preventDefault()
      const back =
        event.key === 'ArrowUp' || (event.key === 'Enter' && event.shiftKey)
      const next = inputs[i + (back ? -1 : 1)]
      if (next) {
        next.focus()
        next.select()
      } else if (!back) reply.focus()
    }
    return input.value
  })
  update(entries)
}
