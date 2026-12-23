import { bothWays, inDark } from './dark'
import { inspect, reader, zoomable } from './reader'
import { canTrend, named, sparkline } from './told'
import { dataOf, wordColumns } from './data'
import { drawn, tinted, render } from './render'
import { together } from './tip'
import { canSplit, hasFills, hasOverlays, isFlat, isMap, isSingle, type Spec } from './types'
import { toColumn } from './maps'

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
  const to = s.type === 'route-map' ? toColumn(s)?.name : undefined
  const group = (isFlat(s.type) && !s.panels) || s.type === 'strip' ? s.marks.group : ''
  for (const x of wordColumns(s)) {
    if (s.type === 'table' || x.name === tint || x.name === group || x.name === to) columns.add(x.col)
  }
  // Columns the tooltips name are there for readers to see.
  if (s.tip.show !== 'none') for (const name of [...s.tip.with, ...(s.tip.show === 'own' ? named(s.tip.text) : [])]) { const at = s.table[0].findIndex((h, i) => i > 0 && h.trim() === name); if (at > 0) columns.add(at) }
  if (s.tip.trend && s.tip.show !== 'none' && canTrend(data)) for (const x of data.series) if (x.col > 0) columns.add(x.col)
  const indices = [...columns].sort((a, b) => a - b)
  const project = (row: string[]) => indices.map(i => row[i] ?? '')
  const rows = s.table.slice(1).filter(row => row.some(c => c.trim()))
  const byName = new Map(data.cats.map((name, i) => [name, rows[i]]))
  const derived = measures.filter(x => x.col < -1)
  const number = new Intl.NumberFormat(s.format.locale, { maximumFractionDigits: 6, useGrouping: false })
  return [
    [...project(s.table[0]), ...derived.map(x => x.name)],
    ...shown.cats.map((name, i) => [...project(byName.get(name)!), ...derived.map(x => x.values[i] === null ? '' : number.format(x.values[i]))]),
  ]
}

/** Reader-side code: show the value under the pointer, or of the closest point on lines and scatters. */
export const webHeight = (s: Spec) => s.height + 36
const SCRIPT = `const together=${together};const sparkline=${sparkline};const t=document.getElementById('t'),r=document.getElementById('r');
function point(svg,e){const b=svg.getBoundingClientRect(),k=b.width/svg.viewBox.baseVal.width;let best,min=80;
for(const c of svg.pts??=[...svg.querySelectorAll('circle[fill=transparent][data-tip]')]){const x=b.left+c.cx.baseVal.value*k,y=b.top+c.cy.baseVal.value*k,d=Math.hypot(x-e.clientX,y-e.clientY);if(d<min){min=d;best={x,y,c,s:c.dataset.tip}}}return best}
function show(e){const svg=e.target.closest?.('svg'),c=e.target.closest?.('[data-tip]')?.getAttribute('data-tip'),p=e.mark?(e.mark.matches('circle')?{c:e.mark,s:c,x:e.clientX,y:e.clientY}:null):svg&&point(svg,e),s=p?p.s:c;t.hidden=!s;t.style.left='0px';r.hidden=!p;if(!s)return;
if(p){r.style.left=p.x+'px';r.style.top=p.y+'px'}const x=p?p.x:e.clientX,y=p?p.y:e.clientY;const a=p&&together(p.c);t.textContent=a?'':s;if(a){t.append(Object.assign(document.createElement('b'),{textContent:a.head}));for(const q of a.rows){const d=document.createElement('div'),i=document.createElement('i'),n=document.createElement('em');i.style.background=q.color;n.textContent=q.value;d.append(i,q.name,n);if(q.on)d.className='on';t.append(d)}if(a.more)t.append(Object.assign(document.createElement('div'),{textContent:'and '+a.more+' more'}))}const f=(p?p.c:e.target).getAttribute?.('data-spark');if(f){const g=document.createElementNS('http://www.w3.org/2000/svg','svg'),l=document.createElementNS('http://www.w3.org/2000/svg','polyline'),pts=sparkline(f,120,32);g.setAttribute('class','spark');l.setAttribute('points',pts);const c=document.createElementNS('http://www.w3.org/2000/svg','circle'),q=pts.split(' ').pop().split(',');c.setAttribute('cx',q[0]);c.setAttribute('cy',q[1]);c.setAttribute('r',2.5);g.append(l,c);t.append(g)}const w=t.offsetWidth,h=t.offsetHeight;
t.style.left=Math.max(4,Math.min(innerWidth-w-4,x-w/2))+'px';t.style.top=(y-h-14<0?y+18:y-h-14)+'px'}
addEventListener('pointermove',show);addEventListener('pointerdown',show);function clearTip(){t.hidden=r.hidden=true;document.getElementById('announcement').textContent=''}
document.addEventListener('pointerleave',e=>{if(e.pointerType!=='touch')clearTip()});addEventListener('pointercancel',clearTip);addEventListener('resize',clearTip);
;(${inspect})(show,clearTip);(${zoomable})(clearTip)`

/** Many panels stand below each other on a phone, and each needs a height it can be read at. */
export function heightAt(s: Spec, w: number): number {
  if (!s.panels || !canSplit(s.type) || isMap(s.type) || w >= 560 || w >= s.width) return s.height
  const { cats, series } = drawn(s), one = isFlat(s.type) ? Math.min(cats.length, 24) * s.style.textSize * 1.3 + 50 : 130
  return Math.max(s.height, Math.ceil(Math.ceil(series.length / (isFlat(s.type) ? Math.max(1, Math.floor((w * 0.6) / 150)) : 2)) * one + 120))
}

/** The widths a page is drawn at, close to each other so the chart fills its column. It may grow a little over its own size. Land weighs too much to repeat often. */
const widthsOf = (s: Spec): number[] => (isMap(s.type) ? [300, 360, 420, 500, 600, 720, 860, 1000, 1200] : [300, 340, 380, 420, 470, 520, 580, 640, 710, 780, 860, 940, 1030, 1130, 1240, 1360]).filter((w) => w < s.width - 20).concat(s.width, isMap(s.type) ? [] : [1.1, 1.22, 1.35].map((k) => Math.round(s.width * k)).filter((w) => w <= 1400))
export const widest = (s: Spec) => widthsOf(s).at(-1)!

/**
 * One self-contained page. The chart is drawn at several widths and CSS shows the one that fits,
 * so labels are laid out again for phones instead of shrinking.
 */
export const toPage = (s: Spec, font: string): string => (s.dark ? bothWays(page(s, font), page(inDark(s), '')) : page(s, font))
function page(s: Spec, font: string): string {
  const widths = widthsOf(s)
  const hide = widths.map((w, i) => {
    const from = i ? `(min-width:${w}px)` : '', to = i < widths.length - 1 ? `(max-width:${widths[i + 1] - 0.02}px)` : ''
    return `@media ${[from, to].filter(Boolean).join(' and ') || 'all'}{.w${w}{display:block}main{max-width:${w}px}#show-data{margin-left:${w >= 560 ? s.style.padding : Math.min(s.style.padding, 16)}px}}`
  }).join('')
  // Wide titles need a smaller size on narrow sheets.
  const at = (w: number): Spec => (w >= 560 ? s : { ...s, style: { ...s.style, titleSize: Math.min(s.style.titleSize, w < 420 ? 20 : 24), padding: Math.min(s.style.padding, 16) } })
  const charts = widths.map((w) => `<div class="w w${w}">${render(at(w), { width: w, height: heightAt(s, w), tips: true, listed: w < 560 && w < s.width })}</div>`).join('')
  const [head, ...rows] = publicTable(s)
  const parsed = dataOf({ table: [head, ...rows], mark: s.mark })
  const values = new Map(parsed.series.map(x => [x.col, x.values]))
  const headers = head.map((h, i) => `<th scope="col"><button tabindex="-1">${esc(h || (i ? 'Value' : 'Name'))}</button></th>`).join('')
  const cells = rows.map((row, index) => '<tr>' + row.map((c, i) => {
    const value = values.get(i)?.[index]
    return i ? `<td${value == null ? '' : ' data-number="' + value + '"'}>${esc(c)}</td>` : `<th scope="row">${esc(c)}</th>`
  }).join('') + '</tr>').join('')
  const toggle = `<button id="show-data" aria-expanded="false" aria-controls="values">Show data</button>`
  const table = `<section id="values" class="sr" aria-label="Chart data">
      <div class="tools"><input type="search" aria-label="Search rows" placeholder="Search rows"><output></output>
        <button id="prev" aria-label="Previous page">‹</button><button id="next" aria-label="Next page">›</button></div>
      <div class="scroll"><table><caption class="sr">${esc(s.alt || s.title)}</caption><thead><tr>${headers}</tr></thead><tbody>${cells}</tbody></table></div>
    </section>`
  const { style: st } = s
  return `<!doctype html><html lang="${s.format.locale.slice(0, 2)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(s.title || 'Chart')}</title><style>${font}body{margin:0;background:${esc(st.background)};overflow-x:hidden}#graphic:focus-visible{outline:2px solid currentColor;outline-offset:-2px}main{margin:0 auto}.w{display:none}.w svg{display:block;max-width:100%}.w svg text{pointer-events:none}[data-tip]{cursor:default}#t{position:fixed;pointer-events:none;white-space:pre-wrap;overflow-wrap:anywhere;width:max-content;max-width:min(320px,calc(100vw - 8px));box-sizing:border-box;padding:8px 12px;border-radius:8px;background:${esc(st.text)};color:${esc(st.background)};font:12px/16px "${esc(st.font)}",sans-serif}#t div{display:flex;align-items:center;gap:8px;line-height:20px;opacity:.72}#t div.on{opacity:1}#t i{width:8px;height:8px;border-radius:50%}#t em{flex:1;padding-left:16px;text-align:right;font-style:normal;font-weight:600;font-variant-numeric:tabular-nums}#t .spark{display:block;width:120px;height:32px;margin-top:4px}#t polyline{fill:none;stroke:currentColor;stroke-width:1.5;stroke-linejoin:round}#t .spark circle{fill:currentColor}.w{position:relative}.zoomer{position:absolute;display:grid;gap:1px;border-radius:7px;overflow:hidden;box-shadow:0 0 0 1px ${esc(st.grid)}}.zoomer button{width:28px;height:28px;border:0;font:18px/1 sans-serif;color:${esc(st.text)};background:${esc(st.background)};cursor:pointer}.zoomer button:disabled{opacity:.4;cursor:default}#r{position:fixed;pointer-events:none;box-sizing:border-box;width:14px;height:14px;margin:-7px;border-radius:50%;border:2px solid ${esc(st.text)}}#r[hidden]{display:none}.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}body{color:${esc(st.text)};font:14px system-ui}button,input{color:inherit;background:inherit;font:inherit;padding:6px 9px;border:0}button{cursor:pointer}button:disabled{opacity:.4}button:hover:not(:disabled){text-decoration:underline}#show-data{display:block;height:36px;padding:0 0 8px;opacity:.75;text-decoration:underline;text-underline-offset:3px}${hide}
#values:not(.sr){height:${s.height}px;display:flex;flex-direction:column}.sr .tools{display:none}.sr .scroll{overflow:visible}.tools{display:flex;align-items:center;gap:4px;padding:4px 8px;white-space:nowrap}input{min-width:0;flex:1;border:1px solid currentColor;border-radius:5px}output{font-variant-numeric:tabular-nums;font-size:12px}.scroll{overflow:auto}table{width:100%;border-spacing:0;font-variant-numeric:tabular-nums;white-space:nowrap}td,th{text-align:right;padding:8px 10px;border-bottom:1px solid ${esc(st.grid)}}th{background:${esc(st.background)}}thead th{position:sticky;top:0;z-index:2}th:first-child{text-align:left;position:sticky;left:0}thead th:first-child{z-index:3}th button{padding:4px 0;font-weight:600}th button:after{content:' ↕'}[aria-sort=ascending] button:after{content:' ↑'}[aria-sort=descending] button:after{content:' ↓'}
</style></head><body><main>${s.title ? '' : `<h1 class="sr">${esc(s.alt || 'Chart')}</h1>`}<div id="graphic">${charts}</div>${table}${toggle}</main><span id="announcement" class="sr" role="status"></span><div id="r" hidden></div><div id="t" hidden></div><script>${SCRIPT}\n;(${reader})()</script></body></html>`
}
