import { dataOf, wordColumns } from './data'
import { drawn, tinted, render } from './render'
import { together } from './tip'
import { hasFills, hasOverlays, isFlat, isSingle, type Spec } from './types'

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

// An embed travels with its HTML. Only include fields the reader can see or inspect.
export function publicTable(s: Spec) {
  const data = dataOf(s), shown = drawn(s)
  const columns = new Set([0])
  const measures = isSingle(s.type) ? shown.series.slice(0, 1)
    : s.type === 'scatter' ? shown.series.filter((x, i) => i < 2 || x.name === s.marks.size)
    : shown.series
  for (const x of measures) if (x.col > 0) columns.add(x.col)
  const bounds = hasFills(s.type) ? s.fills.flatMap(x => [x.from, x.to])
    : hasOverlays(s.type) ? s.overlays.flatMap(x => [x.column, x.to]) : []
  if (!s.panels) for (const x of data.series) if (bounds.includes(x.name)) columns.add(x.col)
  const tint = tinted(s)?.name
  const group = (isFlat(s.type) && !s.panels) || s.type === 'strip' ? s.marks.group : ''
  for (const x of wordColumns(s)) {
    if (s.type === 'table' || x.name === tint || x.name === group) columns.add(x.col)
  }
  const indices = [...columns].sort((a, b) => a - b)
  const project = (row: string[]) => indices.map(i => row[i] ?? '')
  const rows = s.table.slice(1).filter(row => row.some(c => c.trim()))
  const byName = new Map(data.cats.map((name, i) => [name, rows[i]]))
  return [project(s.table[0]), ...shown.cats.map(name => project(byName.get(name)!))]
}

/** Reader-side code: show the value under the pointer, or of the closest point on lines and scatters. */
const SCRIPT = `const together=${together};const t=document.getElementById('t'),r=document.getElementById('r');
function point(svg,e){const b=svg.getBoundingClientRect(),k=b.width/svg.viewBox.baseVal.width;let best,min=80;
for(const c of svg.pts??=[...svg.querySelectorAll('circle[fill=transparent][data-tip]')]){const x=b.left+c.cx.baseVal.value*k,y=b.top+c.cy.baseVal.value*k,d=Math.hypot(x-e.clientX,y-e.clientY);if(d<min){min=d;best={x,y,c,s:c.dataset.tip}}}return best}
function show(e){const svg=e.target.closest?.('svg'),c=e.target.getAttribute?.('data-tip'),p=svg&&point(svg,e),s=p?p.s:c;t.hidden=!s;r.hidden=!p;if(!s)return;
if(p){r.style.left=p.x+'px';r.style.top=p.y+'px'}const x=p?p.x:e.clientX,y=p?p.y:e.clientY;const a=p&&together(p.c);t.textContent=a?'':s;if(a){t.append(Object.assign(document.createElement('b'),{textContent:a.head}));for(const q of a.rows){const d=document.createElement('div'),i=document.createElement('i'),n=document.createElement('em');i.style.background=q.color;n.textContent=q.value;d.append(i,q.name,n);if(q.on)d.className='on';t.append(d)}}const w=t.offsetWidth,h=t.offsetHeight;
t.style.left=Math.max(4,Math.min(innerWidth-w-4,x-w/2))+'px';t.style.top=(y-h-14<0?y+18:y-h-14)+'px'}
addEventListener('pointermove',show);addEventListener('pointerdown',show);document.addEventListener('pointerleave',()=>{t.hidden=r.hidden=true})`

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
  const charts = widths.map((w) => `<div class="w w${w}">${render(at(w), { width: w, height: s.height, tips: true, listed: w < 560 && w < s.width })}</div>`).join('')
  const [head, ...rows] = publicTable(s)
  const table = `<table class="sr"><caption>${esc(s.alt || s.title)}</caption><tr>${head.map((h) => `<th scope="col">${esc(h)}</th>`).join('')}</tr>${rows.map((r) => `<tr>${r.map((c, i) => (i ? `<td>${esc(c)}</td>` : `<th scope="row">${esc(c)}</th>`)).join('')}</tr>`).join('')}</table>`
  const { style: st } = s
  return `<!doctype html><html lang="${s.format.locale.slice(0, 2)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(s.title || 'Chart')}</title><style>${font}body{margin:0;background:${esc(st.background)};overflow-x:hidden}.w{display:none}.w svg{display:block;max-width:100%}${hide}[data-tip]{cursor:default}#t{position:fixed;pointer-events:none;white-space:pre;padding:8px 12px;border-radius:8px;background:${esc(st.text)};color:${esc(st.background)};font:12px/16px "${esc(st.font)}",sans-serif}#t div{display:flex;align-items:center;gap:8px;line-height:20px;opacity:.72}#t div.on{opacity:1}#t i{width:8px;height:8px;border-radius:50%}#t em{flex:1;padding-left:16px;text-align:right;font-style:normal;font-weight:600;font-variant-numeric:tabular-nums}#r{position:fixed;pointer-events:none;box-sizing:border-box;width:14px;height:14px;margin:-7px;border-radius:50%;border:2px solid ${esc(st.text)}}#r[hidden]{display:none}.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}</style></head><body>${charts}${table}<div id="r" hidden></div><div id="t" hidden></div><script>${SCRIPT}</script></body></html>`
}
