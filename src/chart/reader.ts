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

/** Zoom and move the map of a published page. Words and circles grow more slowly than the land, so more of it can be seen. */
export function zoomable(clear: () => void) {
  document.querySelectorAll<SVGGElement>('.zoom').forEach(layer => {
    const svg = layer.ownerSVGElement!, [left, top, right, bottom] = layer.dataset.box!.split(' ').map(Number)
    // Marks keep their size, with all that is in them.
    const marks = [...layer.querySelectorAll<SVGElement>('.mark')].map(el => ({ el, at: el.dataset.at!.split(' ').map(Number) })), loose = (el: Element) => !el.closest('.mark')
    const circles = [...layer.querySelectorAll('circle')].filter(loose).map(el => ({ el, r: +el.getAttribute('r')! }))
    const words = [...layer.querySelectorAll('text')].filter(loose).map(el => ({ el, x: el.getAttribute('x'), y: el.getAttribute('y') }))
    const strokes = [...layer.querySelectorAll('[stroke-width]:not(text)')].filter(el => !el.closest('text') && loose(el)).map(el => ({ el, w: +el.getAttribute('stroke-width')! }))
    let zoom = 1, x = 0, y = 0
    const bar = document.createElement('div'), nearer = document.createElement('button'), farther = document.createElement('button')
    bar.className = 'zoomer'
    nearer.textContent = '+'; nearer.setAttribute('aria-label', 'Zoom in')
    farther.textContent = '−'; farther.setAttribute('aria-label', 'Zoom out')
    bar.append(nearer, farther)
    const size = svg.viewBox.baseVal
    bar.style.right = ((size.width - right) / size.width) * 100 + '%'
    bar.style.bottom = ((size.height - bottom + Number(layer.dataset.lift ?? 0)) / size.height) * 100 + '%'
    svg.parentElement!.append(bar)
    function draw() {
      // The map always fills its frame.
      x = Math.max(right - right * zoom, Math.min(left - left * zoom, x))
      y = Math.max(bottom - bottom * zoom, Math.min(top - top * zoom, y))
      layer.setAttribute('transform', 'translate(' + x + ' ' + y + ') scale(' + zoom + ')')
      const less = Math.pow(zoom, -0.75)
      circles.forEach(q => q.el.setAttribute('r', String(q.r * less)))
      strokes.forEach(q => q.el.setAttribute('stroke-width', String(q.w / zoom)))
      words.forEach(q => q.el.setAttribute('transform', 'translate(' + q.x + ' ' + q.y + ') scale(' + less + ') translate(-' + q.x + ' -' + q.y + ')'))
      marks.forEach(q => q.el.setAttribute('transform', 'translate(' + q.at.map(n => n * (1 - less)) + ') scale(' + less + ')'))
      nearer.disabled = zoom >= 12
      farther.disabled = zoom <= 1
      svg.style.touchAction = zoom > 1 ? 'none' : 'pan-y'
      svg.style.cursor = zoom > 1 ? 'grab' : ''
      clear()
    }
    function to(next: number, cx = (left + right) / 2, cy = (top + bottom) / 2) {
      next = Math.max(1, Math.min(12, next))
      x = cx - ((cx - x) * next) / zoom
      y = cy - ((cy - y) * next) / zoom
      zoom = next
      draw()
    }
    const at = (e: MouseEvent) => { const b = svg.getBoundingClientRect(), k = size.width / b.width; return [(e.clientX - b.left) * k, (e.clientY - b.top) * k] }
    const inside = (e: MouseEvent) => { const [a, b] = at(e); return a > left && a < right && b > top && b < bottom }
    nearer.onclick = () => to(zoom * 1.8)
    farther.onclick = () => to(zoom / 1.8)
    svg.addEventListener('dblclick', e => { if (inside(e)) { const [a, b] = at(e); to(zoom * 1.8, a, b) } })
    // A plain wheel scrolls the page the chart stands in. A pinch on a trackpad arrives with the control key.
    svg.addEventListener('wheel', e => { if ((e.ctrlKey || e.metaKey) && inside(e)) { e.preventDefault(); const [a, b] = at(e); to(zoom * Math.exp(-e.deltaY / 120), a, b) } }, { passive: false })
    const down = new Map<number, number[]>()
    svg.addEventListener('pointerdown', e => { if (inside(e)) down.set(e.pointerId, at(e)) })
    addEventListener('pointermove', e => {
      const was = down.get(e.pointerId)
      if (!was) return
      const now = at(e)
      if (down.size === 1) { if (zoom > 1) { x += now[0] - was[0]; y += now[1] - was[1]; draw() } }
      else {
        const other = [...down].find(q => q[0] !== e.pointerId)![1], far = (p: number[]) => Math.hypot(p[0] - other[0], p[1] - other[1])
        to((zoom * far(now)) / Math.max(1, far(was)), other[0], other[1])
      }
      down.set(e.pointerId, now)
    })
    const up = (e: PointerEvent) => { down.delete(e.pointerId) }
    addEventListener('pointerup', up)
    addEventListener('pointercancel', up)
    document.getElementById('graphic')!.addEventListener('keydown', e => {
      if (!svg.getClientRects().length || (e.key !== '+' && e.key !== '=' && e.key !== '-')) return
      e.preventDefault()
      to(e.key === '-' ? zoom / 1.8 : zoom * 1.8)
    })
    draw()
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
