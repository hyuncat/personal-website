import { escapeText } from '../ui.js'

// The reverse branch accidentally repeats the forward traversal.
const updateBlock = `        if (seen.contains(u))
          step.insert(v);`
const snippet = `bool Graph::Reaches(Tool a, Tool b) const {
  std::set<Tool> left{a}, right{b};
  for (;;) {
    bool fwd = left.size() <= right.size();
    auto& seen = fwd ? left : right;
    std::set<Tool> step;
    for (auto [u, v] : grants) {
      if (fwd) {
${updateBlock}
      } else {
${updateBlock}
      }
    }
    auto before = seen.size();
    seen.merge(step);
    for (Tool t : left) {
      if (right.contains(t)) return true;
    }
    if (seen.size() == before) return false;
  }
}`.split('\n')

const test = `TEST(ToolAccess, BlocksIndirectAccess) {
  const Graph g{.grants = {  // from → to
      {"read_file", "edit_file"},
      {"read_file", "write_file"},
      {"edit_file", "run_command"},
      {"run_command", "manage_task"},
  }};
  Tool a = "read_file", b = "run_command";
  bool blocked = g.Reaches(a, b) ||
                 g.Reaches(b, a);
  EXPECT_TRUE(blocked);
}`

const fixes = {
  12: '        if (seen.contains(v))',
  13: '          step.insert(u);',
}
const faultyLines = Object.keys(fixes).map(Number)

function lineNumbers(reply) {
  return reply
    .replace(/\b(?:lines?|and)\b/gi, ' ')
    .split(/[\s,/&+]+/)
    .filter(Boolean)
    .map((part) => Number(part.match(/^[l#]?(\d+)$/i)?.[1]))
}

export function reviewLinesCorrect(reply) {
  const lines = lineNumbers(reply)
  return (
    lines.length === faultyLines.length &&
    faultyLines.every((n) => lines.includes(n))
  )
}

function cpp(source) {
  return escapeText(source)
    .replace(
      /\b(auto|bool|const|if|else|for|return|true|false|TEST|EXPECT_TRUE)\b/g,
      '<b>$1</b>',
    )
    .replace(/&quot;[a-z_]+&quot;/g, '<em>$&</em>')
    .replace(/\/\/.*$/gm, '<span class="comment">$&</span>')
}

function testResult(passed) {
  const output = passed
    ? '<pre class="test-path">Blocked  read_file → edit_file → run_command</pre>'
    : `<pre class="test-source" tabindex="0" role="region" aria-label="GoogleTest case"><code>${cpp(test)}</code></pre>
      <pre class="test-error">Value of: blocked
  Actual: false
Expected: true</pre>`
  return `<section class="review-test ${passed ? 'passed' : 'failed'}" aria-label="Test result">
    <div class="test-title">
      <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="8" cy="8" r="7" fill="currentColor"/>
        <path d="${passed ? 'M4.5 8l2.5 2.5 4.5-5' : 'M5.5 5.5l5 5m-5 0 5-5'}" stroke="white" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
      </svg>
      <span>ToolAccess.BlocksIndirectAccess</span>
      <strong>${passed ? 'PASSED' : 'FAILED'}</strong>
    </div>
    ${output}
  </section>`
}

function diffLine(n, code, kind = '') {
  const sign = { removed: '−', added: '+' }[kind] ?? ''
  return `<span data-line="${n}" class="${kind}"><span class="diff-sign">${sign}</span>${cpp(code)}</span>`
}

function reviewDiff() {
  const patch = snippet.map((line, i) => {
    const n = i + 1
    return diffLine(n, line, fixes[n] ? 'removed' : '')
  })
  patch.splice(
    faultyLines.at(-1),
    0,
    ...faultyLines.map((n) => diffLine(n, fixes[n], 'added')),
  )
  return `<div class="code-review">
    <pre class="review-source" tabindex="0" role="region" aria-label="Code changes"><code>${patch.join('\n')}</code></pre>
    ${testResult(true)}
  </div>`
}

export function codeReview(fixed = false) {
  if (fixed) return reviewDiff()
  const source = snippet.map(
    (line, i) =>
      `<button type="button" data-line="${i + 1}" aria-pressed="false" aria-label="Flag line ${i + 1}, ${escapeText(line.trim())}">${cpp(line)}</button>`,
  )
  return `<div class="code-review">
    <pre class="review-source" tabindex="0" role="region" aria-label="C++ code review"><code>${source.join('\n')}</code></pre>
    ${testResult(false)}
  </div>`
}

export function connectReview(call, meeting, progress, changed) {
  const editor = call.querySelector('.code-review')
  if (!editor) return
  const field = call.querySelector('#call-answer')
  const response = call.querySelector('.chat-followup')
  const buttons = [...editor.querySelectorAll('button[data-line]')]
  const review = {
    pending: !reviewLinesCorrect(progress.reviewedLines ?? ''),
    update,
    sendLines,
  }

  // Clicks and typed replies share a draft. Only Send can apply the patch.
  function update() {
    response.textContent = ''
    if (!review.pending) return
    const lines = lineNumbers(field.value)
    for (const button of buttons) {
      button.setAttribute(
        'aria-pressed',
        String(lines.includes(Number(button.dataset.line))),
      )
    }
  }

  function showPatch() {
    editor.outerHTML = codeReview(true)
    // The dialog can still be hidden when restoring a saved review.
    requestAnimationFrame(() => {
      const diff = call.querySelector('.review-source')
      const change = diff?.querySelector('.removed')
      if (change) diff.scrollTop = change.offsetTop - diff.clientHeight / 2
    })
    call.querySelector('.call-chat p').textContent = meeting.followUp
    field.placeholder = meeting.placeholder
    field.value = progress.drafts[meeting.guest] ?? ''
    field.setAttribute('aria-label', 'Meeting answer')
    update()
  }

  function sendLines() {
    if (!reviewLinesCorrect(field.value)) {
      response.textContent =
        'Trace read_file → edit_file → run_command. What happens when the search switches sides?'
      return
    }
    progress.reviewedLines = field.value
    review.pending = false
    delete progress.drafts.accessLines
    showPatch()
    changed()
    field.focus()
  }

  if (!review.pending) showPatch()
  else {
    field.placeholder = 'Line numbers'
    field.setAttribute('aria-label', 'Faulty line numbers')
    field.value = progress.drafts.accessLines ?? ''
    update()
    for (const button of buttons) {
      button.onclick = () => {
        const selected = new Set(
          editor.querySelectorAll('[aria-pressed="true"]'),
        )
        if (selected.has(button)) selected.delete(button)
        else selected.add(button)
        field.value = buttons
          .filter((b) => selected.has(b))
          .map((b) => b.dataset.line)
          .join(',')
        field.dispatchEvent(new Event('input'))
      }
    }
  }
  return review
}
