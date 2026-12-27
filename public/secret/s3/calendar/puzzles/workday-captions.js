import { escapeText } from '../ui.js'

// Each microphone catches a different subsequence of the same spelling.
// Keep the surviving letters together so the gaps don't give away positions.
function spelling(laptop, phone) {
  return `<dl>
    <dt>Erika · Laptop</dt><dd>${laptop}</dd>
    <dt>Erika · Phone</dt><dd>${phone}</dd>
  </dl>`
}

export function captionHistory(clue) {
  return `<div class="live-captions">
    <div class="caption-header">
      <span>Live captions · Erika</span>
      <span class="connection">
        <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          <path d="M1 11h2v3H1zm4-3h2v6H5z"/>
          <path opacity=".35" d="M9 5h2v9H9zm4-3h2v12h-2z"/>
        </svg>
        Poor connection · Incomplete captions
      </span>
    </div>
    <p>${escapeText(clue)}</p>
    ${spelling('P R E R K', 'R I D O C')}
    <p>...get that? Okay I'll spell it ag...</p>
    ${spelling('D E R O', 'I E C K')}
    <p class="caption-followup" aria-live="polite" aria-atomic="true">...Jeff? ...Am I froz... or are you thinki...?</p>
    <p class="chat-reply" role="status"></p>
  </div>`
}

export function connectCaptions(call, progress, changed) {
  const line = call.querySelector('.caption-followup')
  if (!line || progress.erikaFollowupSeen) return

  const text = line.textContent
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  line.ariaBusy = 'true'
  line.dataset.remaining = text
  line.textContent = ''

  let timer = setTimeout(typeNext, 15000)
  call.addEventListener('close', () => clearTimeout(timer), { once: true })

  function typeNext() {
    if (!call.open || !line.isConnected) return
    const end = reducedMotion.matches
      ? text.length
      : line.textContent.length + 1
    line.textContent = text.slice(0, end)
    if (end === text.length) {
      delete line.dataset.remaining
      line.ariaBusy = 'false'
      progress.erikaFollowupSeen = true
      changed()
      return
    }
    line.dataset.remaining = text.slice(end)
    const last = text[end - 1]
    timer = setTimeout(typeNext, last === '.' ? 110 : last === '?' ? 450 : 65)
  }
}
