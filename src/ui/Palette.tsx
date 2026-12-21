import { Command } from 'cmdk'
import { hasLines, TYPES } from '../chart/types'
import { activeSettings, PARTS, settingId } from '../chart/settings'
import { THEMES } from '../chart/themes'
import { copyPng, savePng, saveSvg } from '../export'
import { duplicate, jump, open as openChart, put, redo, undo, useChart, useStore } from '../store'
import { addLine, addNote, applyTheme, copyStyle, pasteStyle } from './Inspector'
import { toast } from './toast'

export function Palette({ open, onOpen, onNew, onWeb }: { open: boolean; onOpen: (v: boolean) => void; onNew: () => void; onWeb: () => void }) {
  const spec = useChart()
  const charts = useStore((s) => s.charts)
  const run = (fn: () => unknown) => () => {
    onOpen(false)
    // Let the dialog hand focus back before the action moves it.
    setTimeout(async () => { try { await fn() } catch { toast('That did not work. Try again.') } }, 60)
  }
  const actions: [string, string, () => unknown][] = [
    ['New chart', 'create paste data', onNew], ['Duplicate this chart', 'copy', () => duplicate(spec.id)], ['Add a note', 'annotation text', addNote],
    ...(hasLines(spec.type) ? [['Add a target line', 'goal limit reference threshold', () => addLine('')], ['Add an average line', 'mean reference', () => addLine('average')]] as [string, string, () => unknown][] : []),
    ['Put on a website', 'embed html publish interactive iframe', onWeb],
    ['Copy style', 'theme', () => copyStyle(spec)], ['Paste style', 'theme', pasteStyle],
    ['Copy as PNG', 'export image clipboard', async () => { await copyPng(spec); toast('Copied as PNG') }], ['Download PNG', 'export image', () => savePng(spec)], ['Download SVG', 'export vector', () => saveSvg(spec)],
    ['Undo', '', undo], ['Redo', '', redo],
  ]
  return (
    <Command.Dialog open={open} onOpenChange={onOpen} label="Search settings and actions" overlayClassName="scrim" contentClassName="palette-box" loop>
      <Command.Input placeholder="Search" />
      <Command.List>
        <Command.Empty>No matches. Try gridlines, decimals or donut</Command.Empty>
        <Command.Group heading="Settings">
          {activeSettings(spec).map((x) => (
            <Command.Item key={settingId(x)} value={`${x.label} ${PARTS[x.part]}`} keywords={x.words?.split(' ')} onSelect={run(() => jump(x.part, settingId(x)))}>{x.label}<small>{PARTS[x.part]}</small></Command.Item>
          ))}
        </Command.Group>
        <Command.Group heading="Chart type">
          {TYPES.map((t) => <Command.Item key={t.id} value={`${t.name} chart`} keywords={t.words.split(' ')} onSelect={run(() => put(['type'], t.id))}>{t.name}</Command.Item>)}
        </Command.Group>
        <Command.Group heading="Theme">
          {THEMES.map((t) => <Command.Item key={t.id} value={`${t.name} theme`} onSelect={run(() => applyTheme(t.id))}>{t.name}</Command.Item>)}
        </Command.Group>
        <Command.Group heading="Actions">
          {actions.map(([label, words, fn]) => <Command.Item key={label} value={label} keywords={words.split(' ')} onSelect={run(fn)}>{label}</Command.Item>)}
        </Command.Group>
        <Command.Group heading="Charts">
          {charts.map((c) => <Command.Item key={c.id} value={`${c.title || 'Untitled'} ${c.id}`} onSelect={run(() => openChart(c.id))}>{c.title || 'Untitled chart'}</Command.Item>)}
        </Command.Group>
      </Command.List>
    </Command.Dialog>
  )
}
