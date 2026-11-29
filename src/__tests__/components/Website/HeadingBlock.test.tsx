import React from 'react'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { vi } from 'vitest'
import SectionEditor, {
  ADDABLE_SECTION_TYPES,
  checkSection,
  newSection,
} from '../../../Components/Website/SectionEditors'
import { BLOCKS, getHeadingSize } from '../../../Components/Website/Canvas/canvasBlocks'
import BlockPalette from '../../../Components/Website/Canvas/BlockPalette'
import { renderWithProviders } from '../../testUtils'

// SMN-101: the Header block's editor, check and canvas drawing.
const renderEditor = (section: object) => {
  const onChange = vi.fn()
  renderWithProviders(<SectionEditor section={{ id: 's1', ...section } as never} onChange={onChange} />)
  return onChange
}
const last = (onChange: ReturnType<typeof vi.fn>) => onChange.mock.calls.at(-1)?.[0]
const radio = (name: string) =>
  within(screen.getByRole('radiogroup', { name: 'Title size' })).getByRole('radio', { name })

describe('Header block (SMN-101)', () => {
  test('is in the palette as Header and starts with an empty title', () => {
    expect(ADDABLE_SECTION_TYPES).toContain('heading')
    expect(newSection('heading')).toMatchObject({ type: 'heading', title: '' })
    renderWithProviders(<BlockPalette isFull={false} onAdd={vi.fn()} />)
    expect(screen.getByRole('button', { name: /Header/ })).toBeInTheDocument()
  })

  test('edits the title and the line under it', () => {
    const onChange = renderEditor({ type: 'heading', title: '' })
    expect(screen.getByLabelText('Title')).toHaveAttribute('maxLength', '120')
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Perfect Integration' } })
    expect(last(onChange)).toMatchObject({ title: 'Perfect Integration' })
    fireEvent.change(screen.getByLabelText('Line under the title'), { target: { value: 'One place' } })
    expect(last(onChange)).toMatchObject({ text: 'One place' })
  })

  test('medium is the default; choosing medium again leaves the size out', () => {
    const onChange = renderEditor({ type: 'heading', title: 'T' })
    expect(radio('Medium')).toBeChecked()
    expect(screen.queryByLabelText(/Custom size/)).toBeNull()
    fireEvent.click(radio('Large'))
    expect(last(onChange)).toMatchObject({ size: 'large' })
    const again = renderEditor({ type: 'heading', title: 'T', size: 'small' })
    fireEvent.click(screen.getAllByRole('radio', { name: 'Medium' }).at(-1) as HTMLElement)
    expect(last(again)).not.toHaveProperty('size')
  })

  test('the font size shows for custom only and is set by typing', () => {
    const onChange = renderEditor({ type: 'heading', title: 'T', size: 'custom' })
    const size = screen.getByLabelText('Custom size (12 to 96 px)')
    expect(size).toHaveAttribute('aria-valuemin', '12')
    expect(size).toHaveAttribute('aria-valuemax', '96')
    fireEvent.change(size, { target: { value: '60' } })
    expect(last(onChange)).toMatchObject({ size: 'custom', fontSize: 60 })
  })

  test('checks: a title is required; custom needs a size in range', () => {
    expect(checkSection({ id: 's', type: 'heading', title: 'T' } as never)).toStrictEqual({})
    expect(checkSection({ id: 's', type: 'heading', title: '  ' } as never)).toStrictEqual({ title: 'Required.' })
    expect(checkSection({ id: 's', type: 'heading', title: 'T', size: 'custom' } as never)).toStrictEqual({
      fontSize: 'Enter a size for the custom size.',
    })
    expect(checkSection({ id: 's', type: 'heading', title: 'T', size: 'custom', fontSize: 97 } as never)).toStrictEqual(
      { fontSize: 'The size must be a whole number from 12 to 96.' },
    )
    expect(checkSection({ id: 's', type: 'heading', title: 'T', fontSize: 11 } as never)).toHaveProperty('fontSize')
    expect(checkSection({ id: 's', type: 'heading', title: 'T', size: 'custom', fontSize: 12 } as never)).toStrictEqual(
      {},
    )
  })

  test('the canvas draws the Reader markup: size class, custom variable, centred line', () => {
    const Heading = BLOCKS.heading
    const { container, unmount } = render(
      <Heading section={{ id: 'h', type: 'heading', title: 'Hi', text: 'Line', size: 'large' }} images={{}} />,
    )
    const el = container.querySelector('section') as HTMLElement
    expect(el.className).toBe('site-heading site-heading-large site-heading-centred')
    expect(el.querySelector('h2.site-heading-title')).toHaveTextContent('Hi')
    expect(el.querySelector('p.site-heading-text')).toHaveTextContent('Line')
    unmount()
    const custom = render(
      <Heading
        section={{ id: 'h', type: 'heading', title: 'Hi', size: 'custom', fontSize: 50, style: { align: 'left' } }}
        images={{}}
      />,
    ).container.querySelector('section') as HTMLElement
    expect(custom.className).toBe('site-heading site-heading-custom')
    expect(custom.style.getPropertyValue('--heading-size')).toBe('50px')
    expect(custom.style.textAlign).toBe('left')
    expect(custom.querySelector('p')).toBeNull()
  })

  test('untitled, the canvas shows a faint Header', () => {
    const Heading = BLOCKS.heading
    const { container } = render(<Heading section={{ id: 'h', type: 'heading', title: ' ' }} images={{}} />)
    const title = container.querySelector('h2') as HTMLElement
    expect(title).toHaveTextContent('Header')
    expect(title.style.opacity).toBe('0.35')
  })

  test.each([
    [{ size: 'custom' }, { size: 'medium' }],
    [{ size: 'custom', fontSize: 11 }, { size: 'medium' }],
    [
      { size: 'custom', fontSize: 96 },
      { size: 'custom', fontSize: 96 },
    ],
    [{ size: 'small', fontSize: 40 }, { size: 'small' }],
    [{ size: 'odd' }, { size: 'medium' }],
  ])('size of %p is %p', (fields, expected) => {
    expect(getHeadingSize({ id: 'h', type: 'heading', ...fields })).toStrictEqual(expected)
  })
})
