export default function drinks({ app, progress, header, finishPuzzle }) {
  app.className = 'drinks-page'
  // Use the PNG's ink bounds for both the centered wedge and its hit area.
  const bounds = '108 84 159 152'
  app.innerHTML = `${header()}
    <div class="cheese">
      <button type="button" id="actions" aria-label="Melt the cheese" ${progress.done ? 'hidden' : ''}>
        <svg viewBox="${bounds}" aria-hidden="true">
          <path fill="transparent" pointer-events="fill"
            d="M109 172 Q111 163 124 156 Q170 124 210 94 Q213 92 213 89
               Q216 83 221 87 Q255 118 263 161 Q267 191 263.5 224
               Q267 235 257 235 L177 235 L154 232 Q152 228 147 221
               Q117 189 109 172Z"/>
        </svg>
      </button>
      <svg class="wedge" viewBox="${bounds}" aria-hidden="true">
        <image href="/secret/s3/calendar/art/cheese.png" width="509" height="379"/>
      </svg>
      <img src="/secret/s3/calendar/art/cheezma.png" width="509" height="379" alt="Melted cheese spelling cheezma">
    </div>`
  if (!progress.done) {
    app.querySelector('#actions').addEventListener('click', finishPuzzle, {
      once: true,
    })
  }
}
