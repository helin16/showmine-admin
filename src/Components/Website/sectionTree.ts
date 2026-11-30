import { IWebsiteSection } from '../../Types/Website/IWebsite'

// Blocks that hold blocks (a row, spec 010): the walks every list of sections needs. A block's id is unique across
// the page, nested blocks included, so a block is found by its id.
export const getBlocks = (section: IWebsiteSection): IWebsiteSection[] =>
  Array.isArray(section.blocks) ? (section.blocks as IWebsiteSection[]) : []

// Every block, rows and the blocks inside them, in order.
export const flattenBlocks = (sections: IWebsiteSection[]): IWebsiteSection[] =>
  sections.flatMap((section) => [section, ...flattenBlocks(getBlocks(section))])

// The page's and the shared list's limits count nested blocks too.
export const countBlocks = (sections: IWebsiteSection[]) => flattenBlocks(sections).length

// Where a block is: its position in the list, then in each row down to it. Undefined when it is not there.
export const findPath = (sections: IWebsiteSection[], id?: string): number[] | undefined => {
  for (let i = 0; i < sections.length; i++) {
    if (sections[i].id === id) return [i]
    const inside = findPath(getBlocks(sections[i]), id)
    if (inside) return [i, ...inside]
  }
  return undefined
}

export const getAtPath = (sections: IWebsiteSection[], path: number[]): IWebsiteSection =>
  path.length === 1 ? sections[path[0]] : getAtPath(getBlocks(sections[path[0]]), path.slice(1))

// The list with the block of this id replaced.
export const replaceBlock = (sections: IWebsiteSection[], changed: IWebsiteSection): IWebsiteSection[] =>
  sections.map((section) =>
    section.id === changed.id
      ? changed
      : Array.isArray(section.blocks)
        ? { ...section, blocks: replaceBlock(getBlocks(section), changed) }
        : section,
  )

// The API's path of a block: the path of its place in the top list, then .blocks[i] for each row down to it.
export const getPathName = (top: (index: number) => string, path: number[]) =>
  top(path[0]) +
  path
    .slice(1)
    .map((i) => `.blocks[${i}]`)
    .join('')

type iErrors = { [path: string]: string }
// The ids of the blocks with a problem in or below them, in order; `top` names a top-level block's path.
export const getProblemIds = (sections: IWebsiteSection[], errors: iErrors, top: (index: number) => string) => {
  const found: string[] = []
  const walk = (list: IWebsiteSection[], name: (index: number) => string) =>
    list.forEach((section, i) => {
      const prefix = `${name(i)}.`
      if (Object.keys(errors).some((path) => path.startsWith(prefix))) found.push(section.id)
      walk(getBlocks(section), (j) => `${name(i)}.blocks[${j}]`)
    })
  walk(sections, top)
  return found
}

// The first block with a problem, and the innermost one when the problem is in a row's block.
export const getFirstProblemId = (sections: IWebsiteSection[], errors: iErrors, top: (index: number) => string) => {
  const ids = getProblemIds(sections, errors, top)
  let id = ids[0]
  for (;;) {
    const inner = getBlocks(flattenBlocks(sections).find((s) => s.id === id) || ({} as IWebsiteSection)).find((s) =>
      ids.includes(s.id),
    )
    if (!inner) return id
    id = inner.id
  }
}

// SMN-103, drag and drop. The list a block sits in: the top list, or the blocks of the row `parentId`.
const getList = (sections: IWebsiteSection[], parentId?: string): IWebsiteSection[] | undefined => {
  if (!parentId) return sections
  const path = findPath(sections, parentId)
  return path ? getBlocks(getAtPath(sections, path)) : undefined
}
// The sections with the list at `parentId` (or the top list) changed.
const withList = (
  sections: IWebsiteSection[],
  parentId: string | undefined,
  change: (list: IWebsiteSection[]) => IWebsiteSection[],
): IWebsiteSection[] => {
  if (!parentId) return change(sections)
  const path = findPath(sections, parentId)
  if (!path) return sections
  const row = getAtPath(sections, path)
  return replaceBlock(sections, { ...row, blocks: change(getBlocks(row)) })
}

type iDrop = { kind: 'new'; type: string } | { kind: 'move'; id: string; parentId?: string }
// Whether a drop is allowed: a move stays in its own list (moving across levels is not offered); a new block needs room
// on the page (`max`, nested blocks counted) and in the row (`maxRow`), and a row goes two deep at most.
export const canDropBlock = (
  sections: IWebsiteSection[],
  drag: iDrop,
  target: { parentId?: string; index: number },
  max: number,
  maxRow: number,
) => {
  const list = getList(sections, target.parentId)
  if (!list || target.index < 0 || target.index > list.length) return false
  if (drag.kind === 'move') return drag.parentId === target.parentId && list.some((s) => s.id === drag.id)
  if (countBlocks(sections) >= max) return false
  if (!target.parentId) return true
  if (list.length >= maxRow) return false
  return !(drag.type === 'row' && (findPath(sections, target.parentId) || []).length >= 2)
}

// The sections after the drop: `block` put at the place, or the block `id` moved there within its list.
export const dropBlock = (
  sections: IWebsiteSection[],
  drop: { block: IWebsiteSection } | { id: string },
  target: { parentId?: string; index: number },
): IWebsiteSection[] =>
  withList(sections, target.parentId, (list) => {
    if ('block' in drop) return [...list.slice(0, target.index), drop.block, ...list.slice(target.index)]
    const from = list.findIndex((s) => s.id === drop.id)
    if (from < 0) return list
    const to = from < target.index ? target.index - 1 : target.index
    const moved = [...list]
    const [block] = moved.splice(from, 1)
    moved.splice(to, 0, block)
    return moved
  })
