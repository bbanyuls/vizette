/** What a point says, and what the other lines say at the same place, largest first. Written without helpers, because embeds carry it as text. */
export function together(el: Element): { head: string; rows: { name: string; value: string; color: string; on: boolean }[]; more: number } | null {
  const own = el.getAttribute('data-tip'), color = el.getAttribute('data-c')
  if (!own || !color || el.hasAttribute('data-p')) return null
  const near = [...el.ownerDocument.querySelectorAll('circle[data-c]')].filter((c) => c.closest('svg') === el.closest('svg') && c.getAttribute('cx') === el.getAttribute('cx') && (c.getAttribute('data-tip') ?? '').split('\n')[0] === own.split('\n')[0])
  if (near.length < 2) return null
  // Beside many lines, only the ones closest to the pointer say something.
  const y = (c: Element) => +c.getAttribute('cy')!
  const some = near.sort((a, b) => Math.abs(y(a) - y(el)) - Math.abs(y(b) - y(el))).slice(0, 8).sort((a, b) => y(a) - y(b))
  return { head: own.split('\n')[0], rows: some.map((c) => { const said = c.getAttribute('data-tip')!.split('\n')[1], at = said.lastIndexOf(': '); return { name: said.slice(0, at), value: said.slice(at + 2), color: c.getAttribute('data-c')!, on: c === el } }), more: near.length - some.length }
}
