import { Command } from 'cmdk'
import { useEffect, useState } from 'react'
import { dataOf, nameOf, transpose } from '../chart/data'
import { drawn, entities } from '../chart/render'
import { hasBands, hasFills, hasLines, hasOverlays, isLine, TYPES } from '../chart/types'
import { activeSettings, partName, settingId, SETTINGS, wordsOf, worksWith } from '../chart/settings'
import { THEMES } from '../chart/themes'
import { copyPng, saveBackup, saveCsv, savePng, saveSvg } from '../export'
import { duplicate, edit, jump, open as openChart, openPart, pick, put, redo, remove, undo, useChart, useStore } from '../store'
import { addFill, addLine, addBand, addEvent, addOverlay, addNote, copyStyle, pasteStyle, resize, SIZES } from './Inspector'
import { applyTheme } from './Looks'
import { useMine } from './mine'
import { toggleMode } from './mode'
import { keepTemplate, useTemplates } from './templates'
import { toast } from './toast'

/** Names that start with what was typed come first, then other words in the name, then related words. */
export function rank(value: string, search: string, keywords: string[] = []) {
  const typed = search.toLowerCase().replace(/colour/g, 'color').replace(/\bgray/g, 'grey').trim().split(/\s+/), name = value.toLowerCase(), words = name.split(/\s+/)
  if (typed.length > 1 && name.startsWith(typed.join(' '))) return 1.2
  const scores = typed.map((t) => name.startsWith(t) ? 1 : words.some((w) => w.startsWith(t)) ? 0.9
    : keywords.some((k) => k.toLowerCase() === t) ? 0.8 : keywords.some((k) => k.toLowerCase().startsWith(t)) ? 0.7 : t.length > 2 && name.includes(t) ? 0.4 : 0)
  return Math.min(...scores)
}

export function Palette({ onKeys, onPlaces, open, onOpen, onNew, onWeb, onData, onAll, onExamples, onVersions, onReplace, onSet }: { onKeys: () => void; onPlaces: () => void; onExamples: () => void; onVersions: (of: 'chart' | 'deleted') => void; open: boolean; onOpen: (v: boolean) => void; onNew: () => void; onWeb: () => void; onData: () => void; onAll: () => void; onReplace: () => void; onSet: () => void }) {
  const spec = useChart()
  const [query, setQuery] = useState('')
  useEffect(() => { if (!open) setQuery('') }, [open])
  const charts = useStore((s) => s.charts), mine = useMine((s) => s.themes)
  const active = activeSettings(spec), has = new Set(active.map((x) => x.label))
  const elsewhere = open ? SETTINGS.filter((x, i, all) => !has.has(x.label) && all.findIndex((q) => q.label === x.label) === i).map((x) => ({ x, types: worksWith(x, spec) })).filter((q) => q.types.length) : []
  const run = (fn: () => unknown) => () => {
    onOpen(false)
    // Let the dialog hand focus back before the action moves it.
    setTimeout(async () => { try { await fn() } catch { toast('That did not work. Try again.') } }, 60)
  }
  const names = [...new Set(entities(spec, dataOf(spec)).names)].filter(Boolean).slice(0, 30)
  const actions: [string, string, () => unknown][] = [
    ['New chart', 'create paste data', onNew], ['Edit data', 'table numbers rows columns spreadsheet rename', onData], ['Replace data', 'update refresh new numbers paste keep design', onReplace], ['Make a set of charts', 'many batch one per column row region small multiples series', onSet], ['Save as template', 'reuse start keep design', () => keepTemplate(spec)], ['Swap rows and columns', 'transpose turn flip table data', () => edit((s) => ({ ...s, table: transpose(s.table), calcs: [] }))], ['Duplicate this chart', 'copy', () => duplicate(spec.id)],
    ...(charts.length > 1 ? [['Delete this chart', 'remove trash', () => { remove(spec.id); toast('Chart deleted, ⌘Z to undo') }]] as [string, string, () => unknown][] : []),
    ['See all charts', 'browse overview list grid library shelf shelves folder project', onAll], ['Examples', 'gallery start inspiration sample showcase', onExamples], ['Versions', 'history snapshot restore earlier before recover save', () => onVersions('chart')], ['Deleted charts', 'trash recover bring back restore', () => onVersions('deleted')], ['Suggestions', 'check problems advice improve', () => openPart('checks')], ['Add a note', 'annotation text', () => addNote()],
    ...(hasLines(spec.type) ? [['Add a target line', 'goal limit reference threshold', () => addLine('')], ['Add an average line', 'mean reference', () => addLine('average')]] as [string, string, () => unknown][] : []),
    ...(hasOverlays(spec.type) && dataOf(spec).series.length > 1 ? [['Mark bars from a column', 'overlay goal target comparison last year error bar confidence interval range', () => addOverlay(spec)]] as [string, string, () => unknown][] : []),
    ...(hasFills(spec.type) && dataOf(spec).series.length > 1 ? [['Fill between lines', 'area confidence interval uncertainty band range difference', () => addFill(spec)]] as [string, string, () => unknown][] : []),
    ...(hasBands(spec.type) ? [['Mark an event', 'moment date vertical line annotation', () => addEvent(drawn(spec).cats)], ['Shade a range', 'band period highlight region', () => addBand(drawn(spec).cats)]] as [string, string, () => unknown][] : []),
    ['See as color blind', 'simulate deutan check', () => useStore.setState({ sight: 'blind' })], ['See as grey print', 'simulate black white check', () => useStore.setState({ sight: 'grey' })], ['See normal colors', '', () => useStore.setState({ sight: 'normal' })],
    ['Sizes for posts and slides', 'linkedin instagram story social media presentation article export download png', onPlaces],
    ['Put on a website', 'embed html publish interactive iframe phone mobile responsive web', onWeb],
    ['Copy style', 'theme', () => copyStyle(spec)], ['Paste style', 'theme', pasteStyle],
    ['Copy as PNG', 'export image clipboard', async () => { await copyPng(spec); toast('Copied as PNG') }], ['Download PNG', 'export image', () => savePng(spec)], ['Download PNG for print', 'export image large 4x', () => savePng(spec, 4)], ['Download PNG, no background', 'export image transparent', () => savePng(spec, 2, true)], ['Download SVG', 'export vector', () => saveSvg(spec)], ['Download CSV', 'export data table', () => saveCsv(spec)],
    ['Download a backup', 'save export all charts json', () => saveBackup(charts, mine, useTemplates.getState().list)],
    ['Use light or dark interface', 'mode theme night', toggleMode], ['Keyboard and pointer', 'shortcuts keys hotkeys help mouse', onKeys], ['Undo', '', undo], ['Redo', '', redo],
  ]
  // Before anything is typed, what can be done is more use than a list of settings.
  const doing = (<Command.Group heading="Actions">
          {actions.map(([label, words, fn]) => <Command.Item key={label} value={label} keywords={words.split(' ')} onSelect={run(fn)}>{label}</Command.Item>)}
        </Command.Group>)
  return (
    <Command.Dialog open={open} onOpenChange={onOpen} label="Search settings and actions" filter={rank} overlayClassName="scrim" contentClassName="palette-box" loop>
      <Command.Input placeholder="Search" value={query} onValueChange={setQuery} />
      <Command.List>
        <Command.Empty>No matches. Try gridlines, decimals or donut</Command.Empty>
        {query === '' && doing}
        <Command.Group heading="Settings">
          {active.map((x) => (
            <Command.Item key={settingId(x)} value={`${x.label} ${partName(spec, x.part)}`} keywords={wordsOf(x)} onSelect={run(() => jump(x.part, settingId(x)))}>{x.label}<small>{partName(spec, x.part)}</small></Command.Item>
          ))}
        </Command.Group>
        <Command.Group heading="Series">
          {names.map((n) => <Command.Item key={n} value={`${n} series`} keywords={['color', 'emphasize', 'highlight', 'hide', 'show', ...(isLine(spec.type) ? ['dashed', 'dotted', 'width'] : [])]} onSelect={run(() => pick('series:' + n))}>{n}<small>Color and emphasis</small></Command.Item>)}
        </Command.Group>
        <Command.Group heading="Chart type">
          {TYPES.map((t) => <Command.Item key={t.id} value={`${t.name} chart`} keywords={t.words.split(' ')} onSelect={run(() => put(['type'], t.id))}>{t.name}</Command.Item>)}
        </Command.Group>
        <Command.Group heading="Theme">
          {[...THEMES, ...mine].map((t, i) => <Command.Item key={t.id} value={`${t.name} theme`} onSelect={run(() => applyTheme(t, i >= THEMES.length))}>{t.name}</Command.Item>)}
        </Command.Group>
        <Command.Group heading="Sheet size">
          {SIZES.map(([name, w, h]) => <Command.Item key={name} value={`${name} size`} keywords={['sheet', 'format', 'width', 'height', ...(h > w ? ['phone', 'mobile'] : [])]} onSelect={run(() => resize(w, h))}>{name}<small>{w} × {h}</small></Command.Item>)}
        </Command.Group>
        {query !== '' && doing}
        {elsewhere.length > 0 && <Command.Group heading="In other chart types">
          {elsewhere.map(({ x, types }) => <Command.Item key={x.label} value={`${x.label} elsewhere`} keywords={wordsOf(x)} onSelect={run(() => toast(`${x.label} is for ${types.slice(0, 3).join(', ')}${types.length > 3 ? ' and others' : ''}`))}>{x.label}<small>{types.slice(0, 3).join(', ')}{types.length > 3 ? ` and ${types.length - 3} more` : ''}</small></Command.Item>)}
        </Command.Group>}
        <Command.Group heading="Charts">
          {charts.map((c) => <Command.Item key={c.id} value={`${nameOf(c)} ${c.id}`} onSelect={run(() => openChart(c.id))}>{nameOf(c)}{c.shelf && <small>{c.shelf}</small>}</Command.Item>)}
        </Command.Group>
      </Command.List>
    </Command.Dialog>
  )
}
