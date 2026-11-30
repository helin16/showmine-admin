import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { vi } from 'vitest'
import SiteCanvas from '../../../Components/Website/Canvas/SiteCanvas'
import BlockPalette from '../../../Components/Website/Canvas/BlockPalette'
import { endDrag, getDrag, startDrag } from '../../../Components/Website/Canvas/canvasDrag'
import { canDropBlock, dropBlock } from '../../../Components/Website/sectionTree'
import WebsiteService from '../../../Services/WebsiteService'
import { IWebsiteSection } from '../../../Types/Website/IWebsite'
import { renderWithProviders } from '../../testUtils'
import { stubMatchMedia } from '../Access/domHelpers'

// SMN-103: drag and drop in the block editor.
vi.mock('../../../Services/WebsiteService', () => ({ default: { getReaderUrl: vi.fn() } }))
beforeAll(() => stubMatchMedia())
beforeEach(() => {
  vi.mocked(WebsiteService.getReaderUrl).mockReturnValue(null)
  endDrag()
})

const text = (id: string): IWebsiteSection => ({ id, type: 'text', html: `<p>${id}</p>` })
const row = (id: string, blocks: IWebsiteSection[]): IWebsiteSection => ({ id, type: 'row', blocks })
const ids = (list: IWebsiteSection[]): unknown[] =>
  list.map((s) => (Array.isArray(s.blocks) ? [s.id, ids(s.blocks as IWebsiteSection[])] : s.id))

describe('dropBlock and canDropBlock', () => {
  const page = [text('a'), text('b'), row('r', [text('x'), text('y')]), text('c')]

  test('a new block goes at the place, at the top or in a row', () => {
    expect(ids(dropBlock(page, { block: text('n') }, { index: 1 }))).toStrictEqual([
      'a',
      'n',
      'b',
      ['r', ['x', 'y']],
      'c',
    ])
    expect(ids(dropBlock(page, { block: text('n') }, { index: 4 }))).toStrictEqual([
      'a',
      'b',
      ['r', ['x', 'y']],
      'c',
      'n',
    ])
    expect(ids(dropBlock(page, { block: text('n') }, { parentId: 'r', index: 0 }))).toStrictEqual([
      'a',
      'b',
      ['r', ['n', 'x', 'y']],
      'c',
    ])
  })

  test('a moved block goes to the place in its list, down or up', () => {
    expect(ids(dropBlock(page, { id: 'a' }, { index: 3 }))).toStrictEqual(['b', ['r', ['x', 'y']], 'a', 'c'])
    expect(ids(dropBlock(page, { id: 'c' }, { index: 0 }))).toStrictEqual(['c', 'a', 'b', ['r', ['x', 'y']]])
    expect(ids(dropBlock(page, { id: 'a' }, { index: 1 }))).toStrictEqual(ids(page))
    expect(ids(dropBlock(page, { id: 'x' }, { parentId: 'r', index: 2 }))).toStrictEqual([
      'a',
      'b',
      ['r', ['y', 'x']],
      'c',
    ])
    expect(dropBlock(page, { id: 'nope' }, { index: 0 })).toStrictEqual(page)
  })

  test('a move stays in its own list', () => {
    expect(canDropBlock(page, { kind: 'move', id: 'a' }, { index: 3 }, 30, 12)).toBe(true)
    expect(canDropBlock(page, { kind: 'move', id: 'x', parentId: 'r' }, { parentId: 'r', index: 0 }, 30, 12)).toBe(true)
    expect(canDropBlock(page, { kind: 'move', id: 'a' }, { parentId: 'r', index: 0 }, 30, 12)).toBe(false)
    expect(canDropBlock(page, { kind: 'move', id: 'x', parentId: 'r' }, { index: 0 }, 30, 12)).toBe(false)
  })

  test('limits: the page, the row, rows two deep, a place in the list', () => {
    const add = (type = 'text') => ({ kind: 'new' as const, type })
    expect(canDropBlock(page, add(), { index: 0 }, 30, 12)).toBe(true)
    expect(canDropBlock(page, add(), { index: 0 }, 6, 12)).toBe(false)
    expect(canDropBlock(page, add(), { parentId: 'r', index: 2 }, 30, 2)).toBe(false)
    expect(canDropBlock(page, add(), { index: 5 }, 30, 12)).toBe(false)
    expect(canDropBlock(page, add(), { index: -1 }, 30, 12)).toBe(false)
    expect(canDropBlock(page, add(), { parentId: 'gone', index: 0 }, 30, 12)).toBe(false)
    const nested = [row('r1', [row('r2', [text('z')])])]
    expect(canDropBlock(nested, add('row'), { parentId: 'r1', index: 0 }, 30, 12)).toBe(true)
    expect(canDropBlock(nested, add('row'), { parentId: 'r2', index: 0 }, 30, 12)).toBe(false)
    expect(canDropBlock(nested, add('text'), { parentId: 'r2', index: 0 }, 30, 12)).toBe(true)
  })
})

describe('palette', () => {
  test('a tile starts a drag of a new block; a full page drags nothing', () => {
    const { unmount } = renderWithProviders(<BlockPalette isFull={false} onAdd={vi.fn()} />)
    const tile = screen.getByRole('button', { name: /Header/ })
    expect(tile).toHaveAttribute('draggable', 'true')
    fireEvent.dragStart(tile)
    expect(getDrag()).toStrictEqual({ kind: 'new', type: 'heading' })
    fireEvent.dragEnd(tile)
    expect(getDrag()).toBeUndefined()
    unmount()
    renderWithProviders(<BlockPalette isFull onAdd={vi.fn()} />)
    expect(screen.getByRole('button', { name: /Header/ })).toHaveAttribute('draggable', 'false')
  })
})

describe('canvas', () => {
  const sections = [text('a'), text('b'), row('r', [text('x')]), row('e', [])]
  const draw = (extra = {}) => {
    const onDrop = vi.fn()
    render(
      <SiteCanvas
        {...({
          website: { id: 'w', slug: 's', hasUnpublishedChanges: false },
          pages: [{ id: 'p1', title: 'Home' }],
          currentIndex: 0,
          sections,
          images: {},
          problemIds: [],
          onSelect: vi.fn(),
          onMove: vi.fn(),
          onRemove: vi.fn(),
          onPreview: vi.fn(),
          canPreview: true,
          onDrop,
          ...extra,
        } as never)}
      />,
    )
    return onDrop
  }
  const item = (id: string) => screen.getByTestId(`canvas-item-${id}`)
  // jsdom's drag events carry no pointer position: a mouse event of the same name does, and React reads it.
  const at = (el: HTMLElement, name: 'dragover' | 'drop', clientY = 0) =>
    fireEvent(el, new MouseEvent(name, { bubbles: true, cancelable: true, clientX: clientY, clientY }))

  test('blocks drag; a drop before or after a page block goes there, with a line while over it', () => {
    const onDrop = draw()
    fireEvent.dragStart(item('a'))
    expect(getDrag()).toStrictEqual({ kind: 'move', id: 'a' })
    at(item('b'), 'dragover', 10)
    expect(item('b')).toHaveAttribute('data-drop', 'after')
    at(item('b'), 'drop', 10)
    expect(onDrop).toHaveBeenCalledWith({ kind: 'move', id: 'a' }, { index: 2, anchor: 1 })
    expect(item('b')).not.toHaveAttribute('data-drop')
    expect(getDrag()).toBeUndefined()
  })

  test('before a block, and a new block from the palette', () => {
    const onDrop = draw()
    startDrag({ kind: 'new', type: 'heading' })
    at(item('b'), 'dragover', -1)
    expect(item('b')).toHaveAttribute('data-drop', 'before')
    at(item('b'), 'drop')
    expect(onDrop).toHaveBeenCalledWith({ kind: 'new', type: 'heading' }, { index: 1, anchor: 1 })
  })

  test('a block in a row drags within it; an empty row takes a block', () => {
    const onDrop = draw()
    fireEvent.dragStart(item('x'))
    expect(getDrag()).toStrictEqual({ kind: 'move', id: 'x', parentId: 'r' })
    at(item('x'), 'dragover', 10)
    at(item('x'), 'drop')
    expect(onDrop).toHaveBeenLastCalledWith({ kind: 'move', id: 'x', parentId: 'r' }, { parentId: 'r', index: 1 })
    startDrag({ kind: 'new', type: 'text' })
    const empty = item('e').querySelector('[data-drop-empty]') as HTMLElement
    at(empty, 'dragover')
    expect(empty).toHaveAttribute('data-drop', 'inside')
    at(empty, 'drop')
    expect(onDrop).toHaveBeenLastCalledWith({ kind: 'new', type: 'text' }, { parentId: 'e', index: 0 })
  })

  test('a place canDrop refuses shows no line and takes no drop', () => {
    const onDrop = draw({ canDrop: () => false })
    startDrag({ kind: 'new', type: 'text' })
    at(item('b'), 'dragover', 10)
    expect(item('b')).not.toHaveAttribute('data-drop')
    at(item('b'), 'drop')
    expect(onDrop).not.toHaveBeenCalled()
  })

  test('an empty page takes a block; without onDrop nothing drags', () => {
    const onDrop = draw({ sections: [] })
    startDrag({ kind: 'new', type: 'text' })
    const empty = screen.getByText('Drag a block here')
    at(empty, 'dragover')
    at(empty, 'drop')
    expect(onDrop).toHaveBeenCalledWith({ kind: 'new', type: 'text' }, { index: 0, anchor: 0 })
  })

  test('without onDrop the canvas offers no dragging', () => {
    draw({ onDrop: undefined })
    expect(item('a')).not.toHaveAttribute('draggable')
    expect(item('x')).not.toHaveAttribute('draggable')
    expect(screen.queryByText('Drag a block here')).toBeNull()
  })
})
