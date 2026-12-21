import { render } from './render'
import type { Spec } from './types'

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/** Reader-side code: show the value under the pointer. */
const SCRIPT = `const t=document.getElementById('t');addEventListener('pointermove',e=>{const s=e.target.getAttribute&&e.target.getAttribute('data-tip');t.hidden=!s;if(!s)return;t.textContent=s;const w=t.offsetWidth,h=t.offsetHeight;t.style.left=Math.max(4,Math.min(innerWidth-w-4,e.clientX-w/2))+'px';t.style.top=(e.clientY-h-14<0?e.clientY+18:e.clientY-h-14)+'px'});document.addEventListener('pointerleave',()=>{t.hidden=true})`

/**
 * One self-contained page. The chart is drawn at several widths and CSS shows the one that fits,
 * so labels are laid out again for phones instead of shrinking.
 */
export function toPage(s: Spec, font: string): string {
  const widths = [...new Set([300, 360, 420, 500, 600, 720, 860, 1000, 1200].filter((w) => w < s.width).concat(s.width))]
  const hide = widths.map((w, i) => {
    const from = i ? `(min-width:${w}px)` : '', to = i < widths.length - 1 ? `(max-width:${widths[i + 1] - 0.02}px)` : ''
    return `@media ${[from, to].filter(Boolean).join(' and ') || 'all'}{.w${w}{display:block}}`
  }).join('')
  // Wide titles need a smaller size on narrow sheets.
  const at = (w: number): Spec => (w >= 560 ? s : { ...s, style: { ...s.style, titleSize: Math.min(s.style.titleSize, w < 420 ? 20 : 24), padding: Math.min(s.style.padding, 16) } })
  const charts = widths.map((w) => `<div class="w w${w}">${render(at(w), { width: w, height: s.height, tips: true })}</div>`).join('')
  const [head, ...rows] = s.table
  const table = `<table class="sr"><caption>${esc(s.alt || s.title)}</caption><tr>${head.map((h) => `<th scope="col">${esc(h)}</th>`).join('')}</tr>${rows.map((r) => `<tr>${r.map((c, i) => (i ? `<td>${esc(c)}</td>` : `<th scope="row">${esc(c)}</th>`)).join('')}</tr>`).join('')}</table>`
  const { style: st } = s
  return `<!doctype html><html lang="${s.format.locale.slice(0, 2)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(s.title || 'Chart')}</title><style>@font-face{font-family:"${esc(st.font)}";src:url(${font}) format("woff2");font-weight:100 900}body{margin:0;background:${esc(st.background)};overflow-x:hidden}.w{display:none}.w svg{display:block;max-width:100%}${hide}[data-tip]{cursor:default}#t{position:fixed;pointer-events:none;white-space:pre;padding:8px 12px;border-radius:8px;background:${esc(st.text)};color:${esc(st.background)};font:12px/16px "${esc(st.font)}",sans-serif}.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}</style></head><body>${charts}${table}<div id="t" hidden></div><script>${SCRIPT}</script></body></html>`
}
