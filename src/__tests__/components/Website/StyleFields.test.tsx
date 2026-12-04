import React from 'react'
import { fireEvent, screen, within } from '@testing-library/react'
import { vi } from 'vitest'
import SectionEditor, {
  ADDABLE_SECTION_TYPES,
  checkSection,
  newSection,
} from '../../../Components/Website/SectionEditors'
import { renderWithProviders } from '../../testUtils'

// specs/011-website-block-style (SMN-97 style, SMN-98 Space): the editors.
const renderEditor = (section: object, extra = {}) => {
  const onChange = vi.fn()
  renderWithProviders(<SectionEditor section={{ id: 's1', ...section } as never} onChange={onChange} {...extra} />)
  return onChange
}
const last = (onChange: ReturnType<typeof vi.fn>) => onChange.mock.calls.at(-1)?.[0]
const radio = (group: string, name: string) =>
  within(screen.getByRole('radiogroup', { name: group })).getByRole('radio', { name })

describe('Style part (SMN-97)', () => {
  test('every block type has it, ending its editor', () => {
    ;['hero', 'text', 'buttons', 'tile', 'space', 'row'].forEach((type) => {
      const { unmount } = renderWithProviders(<SectionEditor section={newSection(type)} onChange={vi.fn()} />)
      expect(screen.getByRole('group', { name: 'Style' })).toBeInTheDocument()
      unmount()
    })
  })

  test('sets the colours and clears them again; Clear only shows once set', () => {
    const onChange = renderEditor({ type: 'text', html: '' })
    expect(screen.queryByRole('button', { name: /^Clear/ })).toBeNull()
    fireEvent.change(screen.getByLabelText('Background colour'), { target: { value: '#112233' } })
    expect(last(onChange).style).toStrictEqual({ background: '#112233' })
  })

  test('clearing the last key removes the style object; other keys stay', () => {
    const onChange = renderEditor({ type: 'text', html: '', style: { textColor: '#445566', padding: 8 } })
    fireEvent.click(screen.getByRole('button', { name: 'Clear Text colour' }))
    expect(last(onChange).style).toStrictEqual({ padding: 8 })
  })

  test('an empty style object is removed from the block', () => {
    const onChange = renderEditor({ type: 'text', html: '', style: { padding: 8 } })
    fireEvent.change(screen.getByLabelText('Padding (0-64 px)'), { target: { value: '' } })
    expect(last(onChange)).not.toHaveProperty('style')
  })

  test('align: Default, left, centre, right; Default removes it', () => {
    const onChange = renderEditor({ type: 'text', html: '', style: { align: 'center' } })
    expect(radio('Text alignment', 'Align centre')).toBeChecked()
    fireEvent.click(radio('Text alignment', 'Align right'))
    expect(last(onChange).style).toStrictEqual({ align: 'right' })
    fireEvent.click(radio('Text alignment', 'Default'))
    expect(last(onChange)).not.toHaveProperty('style')
  })

  test.each([
    ['Padding (0-64 px)', 'padding', '99', 64],
    ['Corner radius (0-24 px)', 'cornerRadius', '-3', 0],
    ['Space above (0-96 px)', 'spaceAbove', '200', 96],
    ['Space below (0-96 px)', 'spaceBelow', '5.6', 6],
    ['Maximum width (320-1200 px)', 'maxWidth', '100', 320],
  ])('%s is clamped on blur, not while typing', (label, key, typed, clamped) => {
    const Harness = () => {
      const [section, setSection] = React.useState<{ [k: string]: unknown }>({ id: 's1', type: 'text', html: '' })
      return <SectionEditor section={section as never} onChange={setSection as never} />
    }
    renderWithProviders(<Harness />)
    const input = screen.getByLabelText(label) as HTMLInputElement
    fireEvent.change(input, { target: { value: typed } })
    expect(input.value).toBe(`${typed}`)
    fireEvent.blur(input)
    expect((screen.getByLabelText(label) as HTMLInputElement).value).toBe(`${clamped}`)
    expect(key).toBeTruthy()
  })

  test('a row has no background in Style; a block inside a row does', () => {
    renderEditor({ type: 'row', blocks: [{ id: 'b', type: 'text' }] })
    const group = screen.getByRole('group', { name: 'Style' })
    expect(within(group).queryByLabelText('Background colour')).toBeNull()
    expect(within(group).getByLabelText('Text colour')).toBeInTheDocument()
  })

  test('a block inside a row has Style too', () => {
    renderEditor({ type: 'text', html: '' }, { parents: 1 })
    expect(within(screen.getByRole('group', { name: 'Style' })).getByLabelText('Background colour')).toBeInTheDocument()
  })
})

describe('Space block (SMN-98)', () => {
  test('is in the palette and starts with nothing but its type', () => {
    expect(ADDABLE_SECTION_TYPES).toContain('space')
    expect(newSection('space')).toMatchObject({ type: 'space' })
    expect(newSection('space')).not.toHaveProperty('size')
  })

  test('small is the default, and an absent size shows small', () => {
    const onChange = renderEditor({ type: 'space' })
    expect(radio('Size', 'Small')).toBeChecked()
    expect(screen.queryByLabelText(/Custom height/)).toBeNull()
    fireEvent.click(radio('Size', 'Large'))
    expect(last(onChange)).toMatchObject({ size: 'large' })
  })

  test('choosing small again leaves the size out', () => {
    const onChange = renderEditor({ type: 'space', size: 'large' })
    fireEvent.click(radio('Size', 'Small'))
    expect(last(onChange)).not.toHaveProperty('size')
  })

  test('the height shows for custom only, and is required then', () => {
    renderEditor({ type: 'space', size: 'custom' })
    const height = screen.getByLabelText('Custom height (1 to 400 px)')
    expect(height).toHaveAttribute('aria-valuemin', '1')
    expect(height).toHaveAttribute('aria-valuemax', '400')
    expect(checkSection({ id: 's', type: 'space', size: 'custom' })).toHaveProperty('height')
    expect(checkSection({ id: 's', type: 'space', size: 'custom', height: 40 })).toStrictEqual({})
    expect(checkSection({ id: 's', type: 'space' })).toStrictEqual({})
  })

  test('typing a custom height sets it', () => {
    const onChange = renderEditor({ type: 'space', size: 'custom' })
    fireEvent.change(screen.getByLabelText('Custom height (1 to 400 px)'), { target: { value: '120' } })
    expect(last(onChange)).toMatchObject({ size: 'custom', height: 120 })
  })
})

describe('checks and colours (review fixes)', () => {
  test.each([
    ['padding', 5000],
    ['padding', 10.5],
    ['cornerRadius', 25],
    ['spaceAbove', -1],
    ['maxWidth', 319],
  ])('style %s = %s cannot be saved', (key, value) => {
    expect(checkSection({ id: 's', type: 'text', style: { [key]: value } })).toHaveProperty([`style.${key}`])
  })

  test('style numbers at the limits can be saved', () => {
    expect(
      checkSection({ id: 's', type: 'text', style: { padding: 64, maxWidth: 1200, cornerRadius: 0 } }),
    ).toStrictEqual({})
  })

  test('a style number problem shows under its field', () => {
    renderEditor({ type: 'text', style: { padding: 5000 } }, { errors: { 'style.padding': 'Too big' } })
    expect(screen.getByRole('alert')).toHaveTextContent('Too big')
  })

  test.each([0, 401, 1.5, 500])('space height %s cannot be saved', (height) => {
    expect(checkSection({ id: 's', type: 'space', size: 'custom', height })).toHaveProperty('height')
  })

  test('space height 1 and 400 can be saved; a typed height is clamped on blur', () => {
    expect(checkSection({ id: 's', type: 'space', size: 'custom', height: 1 })).toStrictEqual({})
    expect(checkSection({ id: 's', type: 'space', size: 'custom', height: 400 })).toStrictEqual({})
    const onChange = renderEditor({ type: 'space', size: 'custom', height: 500 })
    fireEvent.blur(screen.getByLabelText('Custom height (1 to 400 px)'))
    expect(last(onChange)).toMatchObject({ height: 400 })
  })

  test('unset colours do not show black, so black is a real choice', () => {
    renderEditor({ type: 'text', html: '' })
    expect(screen.getByLabelText('Background colour')).toHaveValue('#ffffff')
    expect(screen.getByLabelText('Text colour')).not.toHaveValue('#000000')
  })
})

describe('class names (SMN-99)', () => {
  test('are typed, tidied on leaving the field, and removed when emptied', () => {
    const onChange = renderEditor({ type: 'text', html: '', style: { className: ' promo   dark ' } })
    const input = screen.getByLabelText('Class names')
    expect(input).toHaveAttribute('maxLength', '100')
    fireEvent.blur(input)
    expect(last(onChange).style).toStrictEqual({ className: 'promo dark' })
    fireEvent.change(input, { target: { value: 'band' } })
    expect(last(onChange).style).toStrictEqual({ className: 'band' })
    fireEvent.change(input, { target: { value: '' } })
    expect(last(onChange)).not.toHaveProperty('style')
  })

  test('only spaces are removed on leaving the field', () => {
    const onChange = renderEditor({ type: 'text', html: '', style: { className: '   ', padding: 4 } })
    fireEvent.blur(screen.getByLabelText('Class names'))
    expect(last(onChange).style).toStrictEqual({ padding: 4 })
  })

  test('a problem shows at the field', () => {
    renderEditor({ type: 'text', html: '', style: { className: '1st' } }, { errors: { 'style.className': 'Bad name' } })
    expect(screen.getByLabelText('Class names')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('alert')).toHaveTextContent('Bad name')
  })

  test.each([['promo'], ['_a -b c-1'], ['x'.repeat(100)]])('checkSection takes %p', (className) => {
    expect(checkSection({ id: 's', type: 'space', style: { className } } as never)).toStrictEqual({})
  })

  test.each([['1st'], ['a  b'], [' a'], ['a.b'], ['x'.repeat(101)], [7]])('checkSection refuses %p', (className) => {
    expect(checkSection({ id: 's', type: 'space', style: { className } } as never)).toStrictEqual({
      'style.className': 'Use letters, digits, - and _ only, not starting with a digit, separated by single spaces.',
    })
  })
})

describe('anchor (SMN-113)', () => {
  test('is typed, trimmed on leaving the field, and removed when emptied', () => {
    const onChange = renderEditor({ type: 'text', html: '', style: { anchor: ' about ', padding: 4 } })
    const input = screen.getByLabelText('Anchor')
    expect(input).toHaveAttribute('maxLength', '40')
    fireEvent.blur(input)
    expect(last(onChange).style).toStrictEqual({ anchor: 'about', padding: 4 })
    fireEvent.change(input, { target: { value: 'classes' } })
    expect(last(onChange).style).toStrictEqual({ anchor: 'classes', padding: 4 })
    fireEvent.change(input, { target: { value: '' } })
    expect(last(onChange).style).toStrictEqual({ padding: 4 })
  })

  test('a problem shows at the field', () => {
    renderEditor({ type: 'text', html: '', style: { anchor: 'about' } }, { errors: { 'style.anchor': 'Taken' } })
    expect(screen.getByLabelText('Anchor')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('alert')).toHaveTextContent('Taken')
  })

  test.each([['about'], ['a'], ['c-1'], ['a'.repeat(40)], ['site'], ['sites-a']])('checkSection takes %p', (anchor) => {
    expect(checkSection({ id: 's', type: 'space', style: { anchor } } as never)).toStrictEqual({})
  })

  test.each([['About'], ['1st'], ['-a'], ['a b'], [''], ['a'.repeat(41)], [7], ['site-menu']])(
    'checkSection refuses %p',
    (anchor) => {
      expect(checkSection({ id: 's', type: 'space', style: { anchor } } as never)).toStrictEqual({
        'style.anchor': 'Use lowercase letters, digits and - only, starting with a letter (not site-), at most 40.',
      })
    },
  )
})
