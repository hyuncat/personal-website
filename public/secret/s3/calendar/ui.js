export const $ = (id) => document.getElementById(id)
export const clean = (v) =>
  String(v ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
export const escapeText = (value) =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('"', '&quot;')
export const count = (n) => Array.from({ length: n }, (_, i) => i)
export const seq = (n, fn) => count(n).map(fn).join('')

// Each puzzle gets a separate set of fields saved with its tile.
export function fields(progress) {
  function box(key, label, placeholder = '', more = '') {
    return `<input data-field="${key}" aria-label="${escapeText(label)}" value="${escapeText(progress[key])}" placeholder="${escapeText(placeholder)}" autocomplete="off" spellcheck="false" autocapitalize="characters" ${more}>`
  }
  function pick(key, label, options) {
    return `<select data-field="${key}" aria-label="${escapeText(label)}"><option value="">–</option>${options.map((v) => `<option ${progress[key] === String(v) ? 'selected' : ''}>${escapeText(v)}</option>`).join('')}</select>`
  }
  function checkSet(answers) {
    const entries = Object.entries(answers)
    if (!entries.every(([key]) => clean(progress[key]))) return false
    const misses = entries.filter(
      ([key, answer]) => clean(progress[key]) !== clean(answer),
    )
    for (const [key] of misses)
      document
        .querySelector(`[data-field="${key}"]`)
        ?.setAttribute('aria-invalid', 'true')
    return !misses.length
  }
  return { box, pick, checkSet }
}
