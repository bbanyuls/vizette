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
