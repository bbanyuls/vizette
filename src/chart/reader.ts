/** Embedded verbatim in exported pages. Keep this function independent of the app. */
export function reader() {
  const panel = document.querySelector<HTMLElement>('#values')!
  const toggle = document.querySelector<HTMLButtonElement>('#show-data')!
  const search = panel.querySelector('input')!
  const body = panel.querySelector('tbody')!
  const rows = Array.from(body.rows)
  const headers = Array.from(panel.querySelectorAll('thead th'))
  const status = panel.querySelector('output')!
  const prev = panel.querySelector<HTMLButtonElement>('#prev')!
  const next = panel.querySelector<HTMLButtonElement>('#next')!
  const pageSize = 25
  let page = 0, opened = false
  function update() {
    const term = search.value.toLowerCase().trim()
    const matches = rows.filter(row => !term || Array.from(row.cells).some(cell => cell.textContent.toLowerCase().includes(term)))
    const start = page * pageSize, end = Math.min(matches.length, start + pageSize)
    body.replaceChildren(...matches.slice(start, end))
    status.textContent = matches.length ? (start + 1) + '–' + end + ' of ' + matches.length : 'No matches'
    prev.disabled = page === 0
    next.disabled = end >= matches.length
    panel.querySelector('.scroll')!.scrollTop = 0
  }
  function show(open: boolean) {
    opened = open
    toggle.setAttribute('aria-expanded', String(open))
    toggle.textContent = open ? 'Show chart' : 'Show data'
    panel.classList.toggle('sr', !open)
    document.querySelector<HTMLElement>('#graphic')!.hidden = open
    headers.forEach(h => { h.querySelector('button')!.tabIndex = open ? 0 : -1 })
    if (open) { update(); search.focus() }
    else { body.replaceChildren(...rows); toggle.focus() }
  }
  toggle.onclick = () => show(!opened)
  panel.onkeydown = e => { if (e.key === 'Escape') show(false) }
  search.oninput = () => { page = 0; update() }
  prev.onclick = () => { page--; update() }
  next.onclick = () => { page++; update() }
  const collator = new Intl.Collator(document.documentElement.lang, { numeric: true })
  headers.forEach((head, i) => {
    head.querySelector('button')!.onclick = () => {
      const desc = head.getAttribute('aria-sort') === 'ascending'
      headers.forEach(h => h.removeAttribute('aria-sort'))
      head.setAttribute('aria-sort', desc ? 'descending' : 'ascending')
      rows.sort((a, b) => {
        const left = a.cells[i], right = b.cells[i]
        const x = left.dataset.number, y = right.dataset.number
        if (x != null || y != null) {
          if (x == null || y == null) return x == null ? 1 : -1
          return (+x - +y) * (desc ? -1 : 1)
        }
        return collator.compare(left.textContent, right.textContent) * (desc ? -1 : 1)
      })
      page = 0
      update()
    }
  })
}

/** One keyboard stop per chart, even when it contains thousands of marks. */
export function inspect(show: (event: { target: Element; clientX: number; clientY: number; mark: Element }) => void, clear: () => void) {
  const chart = document.getElementById('graphic')!
  if (!chart.querySelector('[data-tip]')) return
  const status = document.getElementById('announcement')!
  chart.tabIndex = 0
  chart.setAttribute('role', 'group')
  chart.setAttribute('aria-label', 'Explore chart values with the arrow keys. Escape closes the tooltip.')
  let index = 0
  function move(key: string) {
    const active = [...chart.querySelectorAll('.w')].find(el => el.getClientRects().length)
    const marks = active?.querySelectorAll('[data-tip]')
    if (!marks?.length) return
    const step = key === 'ArrowRight' || key === 'ArrowDown' ? 1 : key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 0
    index = key === 'Home' ? 0 : key === 'End' ? marks.length - 1 : Math.max(0, Math.min(marks.length - 1, index + step))
    const mark = marks[index], box = mark.getBoundingClientRect()
    show({ target: mark, mark, clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 })
    status.textContent = mark.getAttribute('data-tip')
  }
  chart.onfocus = () => { if (chart.matches(':focus-visible')) move('') }
  chart.onblur = clear
  chart.onkeydown = e => {
    if (e.key === 'Escape') { clear(); return }
    if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
    e.preventDefault()
    move(e.key)
  }
}
