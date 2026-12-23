import { Dialog } from '@base-ui/react/dialog'
import { X } from '@phosphor-icons/react'

const KEYS: [string, [keys: string, does: string][]][] = [
  ['Anywhere', [['⌘ K', 'Search settings and actions'], ['⌘ V', 'New chart from a copied table'], ['⌘ Z', 'Undo'], ['⇧ ⌘ Z', 'Redo'], ['⌘ S', 'Keep this version'], ['B', 'Hold to see the chart as you opened it'], ['Esc', 'One step back'], ['?', 'This list']]],
  ['On the chart', [['← ↑ → ↓', 'Go from part to part, or move a note'], ['⇧ ← →', 'Move a note further'], ['Enter', 'Write, or go to the settings'], ['Delete', 'Remove a note, line or range'], ['Double click', 'Write in a text, or label a value'], ['⌘ while dragging', 'Do not snap']]],
  ['View', [['Space and drag', 'Move the desk'], ['⌘ and scroll', 'Zoom to the pointer'], ['+  −', 'Zoom'], ['0', 'Show the whole chart']]],
]

/** What the keyboard and the pointer do that no button says. */
export function Keys({ onClose }: { onClose: () => void }) {
  return (
    <Dialog.Root open onOpenChange={(v) => v || onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="scrim" />
        <Dialog.Popup className="popup dialog keys" finalFocus={() => document.querySelector<HTMLElement>('.paper-svg')}>
          <header><Dialog.Title>Keyboard and pointer</Dialog.Title><Dialog.Close className="icon" aria-label="Close"><X /></Dialog.Close></header>
          <div>{KEYS.map(([name, list]) => <section key={name}><h3>{name}</h3><dl>{list.map(([keys, does]) => <div key={keys}><dt>{does}</dt><dd>{keys}</dd></div>)}</dl></section>)}</div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
