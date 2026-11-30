// SMN-103: what is being dragged in the editor. The browser lets a drop target read the dragged data only on drop, so
// the canvas keeps it here while the drag is on, to show where it would go (and whether it may) as it moves.
export type iDrag = { kind: 'new'; type: string } | { kind: 'move'; id: string; parentId?: string }
// Where a drop puts it: in the page's (or shared) list, or in the row `parentId`, at `index`. `anchor` is the
// top-level block the line is next to (the Layout page reads it to tell above from below the sample page).
export type iDropTarget = { parentId?: string; index: number; anchor?: number }

let current: iDrag | undefined
export const startDrag = (drag: iDrag) => {
  current = drag
}
export const getDrag = () => current
export const endDrag = () => {
  current = undefined
}
