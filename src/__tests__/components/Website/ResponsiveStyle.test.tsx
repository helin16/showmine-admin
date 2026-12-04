import React from 'react'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { vi } from 'vitest'
import SectionEditor, { checkSection } from '../../../Components/Website/SectionEditors'
import { BLOCKS, getCanvasBlockCss, getHeroRatio } from '../../../Components/Website/Canvas/canvasBlocks'
import { getBlockRules } from '../../../Components/Website/Canvas/blockCss'
import { setCanvasDevice } from '../../../Components/Website/Canvas/canvasDevice'
import { renderWithProviders } from '../../testUtils'

// SMN-102: style per device, the editor's parts closed by default, and a banner showing its whole picture.
const renderEditor = (section: object, extra = {}) => {
  const onChange = vi.fn()
  const result = renderWithProviders(
    <SectionEditor section={{ id: 's1', ...section } as never} onChange={onChange} {...extra} />,
  )
  return { onChange, ...result }
}
const last = (onChange: ReturnType<typeof vi.fn>) => onChange.mock.calls.at(-1)?.[0]
const device = (name: string) =>
  fireEvent.click(
    within(screen.getByRole('radiogroup', { name: 'Device' })).getByRole('radio', { name: new RegExp(`^${name}`) }),
  )

// The device is shared with the canvas for the whole editor; each test starts on desktop.
beforeEach(() => act(() => setCanvasDevice('desktop')))

describe('Style part per device', () => {
  test('is closed until opened, and open by itself with a problem', () => {
    const { container, unmount } = renderEditor({ type: 'text', html: '' })
    const style = container.querySelector('details.website-section-part') as HTMLDetailsElement
    expect(style.open).toBe(false)
    expect(style.querySelector('summary')).toHaveTextContent('Style')
    unmount()
    const withProblem = renderEditor(
      { type: 'text', html: '', style: { tablet: { padding: 99 } } },
      { errors: { 'style.tablet.padding': 'Bad' } },
    )
    expect((withProblem.container.querySelector('details.website-section-part') as HTMLDetailsElement).open).toBe(true)
  })

  test('desktop values are the style keys; new keys and hiding', () => {
    const { onChange } = renderEditor({ type: 'text', html: '' })
    fireEvent.change(screen.getByLabelText('Width (10-100 %)'), { target: { value: '60' } })
    expect(last(onChange).style).toStrictEqual({ width: 60 })
    fireEvent.change(screen.getByLabelText('Maximum height (0-1200 px)'), { target: { value: '300' } })
    fireEvent.click(screen.getByRole('checkbox', { name: 'Hide this block' }))
    expect(last(onChange).style).toStrictEqual({ hidden: true })
  })

  test('a tablet value goes in style.tablet, keeps the desktop ones, and shows "As desktop" when unset', () => {
    const { onChange } = renderEditor({ type: 'text', html: '', style: { padding: 40 } })
    device('Tablet')
    const padding = screen.getByLabelText('Padding (0-64 px)')
    expect(padding).toHaveValue(null)
    expect(padding).toHaveAttribute('placeholder', 'As desktop')
    fireEvent.change(padding, { target: { value: '8' } })
    expect(last(onChange).style).toStrictEqual({ padding: 40, tablet: { padding: 8 } })
    expect(screen.queryByLabelText('Class names')).toBeNull()
    expect(screen.queryByLabelText('Anchor')).toBeNull()
  })

  test('a device may lift the maximum width with 0, and show or hide the block', () => {
    const { onChange } = renderEditor({ type: 'text', html: '', style: { maxWidth: 600, hidden: true } })
    device('Mobile')
    fireEvent.change(screen.getByLabelText('Maximum width (0-1200 px) (0: no limit)'), { target: { value: '0' } })
    expect(last(onChange).style).toStrictEqual({ maxWidth: 600, hidden: true, mobile: { maxWidth: 0 } })
    const show = within(screen.getByRole('radiogroup', { name: 'Show on this device' }))
    expect(show.getByRole('radio', { name: 'As desktop' })).toBeChecked()
    fireEvent.click(show.getByRole('radio', { name: 'Show' }))
    expect(last(onChange).style.mobile).toStrictEqual({ hidden: false })
  })

  test('clearing a device value removes the device, and then the style', () => {
    const { onChange } = renderEditor({ type: 'text', html: '', style: { mobile: { padding: 8 } } })
    device('Mobile')
    fireEvent.change(screen.getByLabelText('Padding (0-64 px)'), { target: { value: '' } })
    expect(last(onChange)).not.toHaveProperty('style')
  })

  test('a device with its own values is marked; an empty one is not', () => {
    renderEditor({ type: 'text', html: '', style: { tablet: { padding: 8 }, mobile: {} } })
    expect(screen.getByRole('radio', { name: 'Tablet •' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Mobile' })).toBeInTheDocument()
  })

  test('a Header has a title size per device, other blocks do not', () => {
    const { onChange, unmount } = renderEditor({ type: 'heading', title: 'T' })
    expect(screen.queryByLabelText('Title size (12-96 px)')).toBeNull()
    device('Mobile')
    fireEvent.change(screen.getByLabelText('Title size (12-96 px)'), { target: { value: '24' } })
    expect(last(onChange).style).toStrictEqual({ mobile: { fontSize: 24 } })
    unmount()
    renderEditor({ type: 'text', html: '' })
    device('Mobile')
    expect(screen.queryByLabelText('Title size (12-96 px)')).toBeNull()
  })

  test('checks: device ranges, a title size only on a Header', () => {
    expect(
      checkSection({
        id: 's',
        type: 'text',
        html: '',
        style: { width: 9, tablet: { maxWidth: 0, minHeight: 1201 } },
      } as never),
    ).toStrictEqual({
      'style.width': 'Enter a whole number from 10 to 100.',
      'style.tablet.minHeight': 'Enter a whole number from 0 to 1200.',
    })
    expect(
      checkSection({ id: 's', type: 'heading', title: 'T', style: { mobile: { fontSize: 11 } } } as never),
    ).toStrictEqual({ 'style.mobile.fontSize': 'Enter a whole number from 12 to 96.' })
    expect(
      checkSection({ id: 's', type: 'text', html: '', style: { mobile: { fontSize: 11 } } } as never),
    ).toStrictEqual({})
    expect(checkSection({ id: 's', type: 'text', html: '', style: { maxWidth: 0 } } as never)).toHaveProperty(
      'style.maxWidth',
    )
  })
})

describe('the other parts closed', () => {
  test('side by side and the pages a shared block shows on are in a closed part', () => {
    const { container } = renderEditor({ type: 'text', html: '' }, { pages: [{ id: 'p1', title: 'Home' }] })
    const parts = container.querySelectorAll('details.website-section-part')
    expect(parts).toHaveLength(2)
    expect(parts[1].querySelector('summary')).toHaveTextContent('Layout and pages')
    expect(within(parts[1] as HTMLElement).getByRole('checkbox', { name: 'Home' })).toBeInTheDocument()
    expect((parts[1] as HTMLDetailsElement).open).toBe(false)
  })

  test('a top-level row has nothing more, so no second part', () => {
    const { container } = renderEditor({ type: 'row', blocks: [] })
    expect(container.querySelectorAll('details.website-section-part')).toHaveLength(1)
  })
})

describe('banner showing its whole picture', () => {
  const images = { a1: { id: 'a1', url: 'https://cdn.test/b.png', fileName: 'b.png' } }
  let loaded: { onload?: () => void; naturalWidth: number; naturalHeight: number; src?: string }[] = []
  beforeEach(() => {
    loaded = []
    vi.stubGlobal(
      'Image',
      class {
        naturalWidth = 1920
        naturalHeight = 550
        onload?: () => void
        src?: string
        constructor() {
          loaded.push(this)
        }
      },
    )
  })
  afterEach(() => vi.unstubAllGlobals())

  test('another picture drops the old size until its own loads; one that does not load leaves none', () => {
    const fitted = {
      id: 's1',
      type: 'hero',
      heading: '',
      imageAssetId: 'a1',
      fitImage: true,
      imageWidth: 1920,
      imageHeight: 550,
    }
    const both = { ...images, a2: { id: 'a2', url: 'https://cdn.test/c.png', fileName: 'c.png' } }
    const onChange = vi.fn()
    const Harness = () => {
      const [section, setSection] = React.useState<object>(fitted)
      return (
        <>
          <button onClick={() => setSection({ ...section, imageAssetId: 'a2' })}>swap</button>
          <SectionEditor
            section={section as never}
            images={both as never}
            onChange={(next) => {
              onChange(next)
              setSection(next)
            }}
          />
        </>
      )
    }
    renderWithProviders(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: 'swap' }))
    expect(last(onChange)).toMatchObject({ imageAssetId: 'a2', fitImage: true })
    expect(last(onChange)).not.toHaveProperty('imageWidth')
    const picture = loaded.at(-1) as { onerror?: () => void; onload?: () => void; src?: string }
    expect(picture.src).toBe('https://cdn.test/c.png')
    onChange.mockClear()
    act(() => picture.onerror?.())
    expect(onChange).not.toHaveBeenCalled()
    act(() => picture.onload?.())
    expect(last(onChange)).toMatchObject({ imageAssetId: 'a2', imageWidth: 1920, imageHeight: 550 })
  })

  test('a picture that does not load drops a size already saved', () => {
    const { onChange } = renderEditor(
      { type: 'hero', heading: '', imageAssetId: 'a1', fitImage: true, imageWidth: 1920, imageHeight: 550 },
      { images },
    )
    act(() => (loaded.at(-1) as { onerror?: () => void }).onerror?.())
    expect(last(onChange)).not.toHaveProperty('imageWidth')
    expect(last(onChange)).toMatchObject({ fitImage: true })
  })

  test('ticking it reads the picture size; unticking drops it', () => {
    const { onChange, rerender } = renderEditor({ type: 'hero', heading: '', imageAssetId: 'a1' }, { images })
    fireEvent.click(screen.getByRole('checkbox', { name: /Show the whole picture/ }))
    const ticked = last(onChange)
    expect(ticked).toMatchObject({ fitImage: true })
    rerender(<SectionEditor section={ticked} onChange={onChange} images={images as never} />)
    expect(loaded.at(-1)?.src).toBe('https://cdn.test/b.png')
    act(() => loaded.at(-1)?.onload?.())
    expect(last(onChange)).toMatchObject({ fitImage: true, imageWidth: 1920, imageHeight: 550 })
    rerender(<SectionEditor section={last(onChange)} onChange={onChange} images={images as never} />)
    fireEvent.click(screen.getByRole('checkbox', { name: /Show the whole picture/ }))
    expect(last(onChange)).not.toHaveProperty('fitImage')
    expect(last(onChange)).not.toHaveProperty('imageWidth')
    expect(last(onChange)).not.toHaveProperty('imageHeight')
  })

  test('without a picture it cannot be ticked', () => {
    renderEditor({ type: 'hero', heading: '' }, { images })
    expect(screen.getByRole('checkbox', { name: /Show the whole picture/ })).toBeDisabled()
  })

  test('the canvas keeps the ratio as the Reader', () => {
    expect(getHeroRatio({ id: 'h', type: 'hero', fitImage: true, imageWidth: 1920, imageHeight: 550 }, 'u')).toBe(
      '1920 / 550',
    )
    expect(getHeroRatio({ id: 'h', type: 'hero', fitImage: true, imageWidth: 1920, imageHeight: 550 })).toBeUndefined()
    expect(getHeroRatio({ id: 'h', type: 'hero', imageWidth: 1920, imageHeight: 550 }, 'u')).toBeUndefined()
    const Hero = BLOCKS.hero
    const el = render(
      <Hero
        section={{
          id: 'h',
          type: 'hero',
          heading: 'P',
          imageAssetId: 'a1',
          fitImage: true,
          imageWidth: 4,
          imageHeight: 1,
        }}
        images={images as never}
      />,
    ).container.querySelector('section') as HTMLElement
    expect(el).toHaveClass('site-hero-fit')
    expect(el.style.aspectRatio).toBe('4 / 1')
  })
})

describe('canvas rules', () => {
  test('the same rules as the site, except hidden blocks stay faintly visible to pick', () => {
    const section = { id: 'b1', type: 'text', style: { width: 50, mobile: { hidden: true } } }
    expect(getBlockRules(section)).toContain('display: none !important')
    const css = getCanvasBlockCss([section])
    expect(css).not.toContain('display: none')
    expect(css).toContain('opacity: 0.35 !important')
    expect(css).toContain('.site .sb-b1 { width: 50%')
  })

  test('a block with per-device values gets its class on the canvas', () => {
    const Text = BLOCKS.text
    const el = render(
      <Text section={{ id: 'b1', type: 'text', html: '<p>x</p>', style: { tablet: { padding: 8 } } }} images={{}} />,
    ).container.querySelector('section') as HTMLElement
    expect(el).toHaveClass('sb-b1')
  })
})

describe('review fixes', () => {
  test('a problem that comes after opening the editor (a save refused) opens the closed part', () => {
    const Harness = () => {
      const [errors, setErrors] = React.useState<{ [key: string]: string }>({})
      return (
        <>
          <button onClick={() => setErrors({ 'style.padding': 'Bad' })}>refused</button>
          <SectionEditor section={{ id: 's1', type: 'text', html: '' } as never} onChange={vi.fn()} errors={errors} />
        </>
      )
    }
    const { container } = renderWithProviders(<Harness />)
    const part = container.querySelector('details.website-section-part') as HTMLDetailsElement
    expect(part.open).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'refused' }))
    expect(part.open).toBe(true)
  })

  test('the device tab follows the shared device, and moves it', () => {
    renderEditor({ type: 'text', html: '' })
    act(() => setCanvasDevice('mobile'))
    expect(
      within(screen.getByRole('radiogroup', { name: 'Device' })).getByRole('radio', { name: 'Mobile' }),
    ).toBeChecked()
    device('Tablet')
    renderEditor({ type: 'text', html: '' })
    expect(
      within(screen.getAllByRole('radiogroup', { name: 'Device' })[1]).getByRole('radio', { name: 'Tablet' }),
    ).toBeChecked()
  })

  test('a problem on a device opens the part on that device; the part stays open once fixed', () => {
    const Harness = () => {
      const [errors, setErrors] = React.useState<{ [key: string]: string }>({ 'style.mobile.padding': 'Bad' })
      return (
        <>
          <button onClick={() => setErrors({})}>fixed</button>
          <SectionEditor
            section={{ id: 's1', type: 'text', html: '', style: { mobile: { padding: 99 } } } as never}
            onChange={vi.fn()}
            errors={errors}
          />
        </>
      )
    }
    const { container } = renderWithProviders(<Harness />)
    expect(
      within(screen.getByRole('radiogroup', { name: 'Device' })).getByRole('radio', { name: /^Mobile/ }),
    ).toBeChecked()
    expect(screen.getByRole('alert')).toHaveTextContent('Bad')
    fireEvent.click(screen.getByRole('button', { name: 'fixed' }))
    expect(screen.queryByRole('alert')).toBeNull()
    expect((container.querySelector('details.website-section-part') as HTMLDetailsElement).open).toBe(true)
  })

  test('the canvas copy of the rules writes what the Reader writes', () => {
    // The same input and output as the Reader's blockCss.test.tsx, so the two copies cannot drift apart unseen.
    expect(
      getBlockRules({
        id: 'b1',
        type: 'text',
        style: {
          padding: 40,
          tablet: { padding: 16, maxWidth: 0, align: 'left', background: '#112233' },
          mobile: { padding: 8, maxWidth: 400, textColor: '#aabbcc', spaceAbove: 0 },
        },
      }),
    ).toBe(
      [
        '@container (max-width: 1023.98px) { .site .sb-b1 { background-color: #112233 !important; text-align: left !important; padding: 16px !important; max-width: none !important } }',
        '@container (max-width: 767.98px) { .site .sb-b1 { padding: 8px !important; margin-top: 0px !important; max-width: 400px !important; margin-inline: auto !important; box-sizing: border-box !important } .site .sb-b1, .site .sb-b1 :is(h1, h2, h3, h4, h5, h6, p, li, span, strong, em, small, blockquote, td, th, figcaption, label, div, a):not(.site-button) { color: #aabbcc !important } }',
      ].join('\n'),
    )
    expect(getBlockRules({ id: 'b1', type: 'text', style: { maxHeight: 300, hidden: true } })).toBe(
      [
        '.site .sb-b1 { max-height: 300px !important; box-sizing: border-box !important; overflow: hidden !important }',
        '.site .sb-b1 img { max-height: 300px !important; width: auto !important; max-width: 100% !important }',
        '@container (min-width: 1024px) { .site .sb-b1, .site .site-flex-item:has(> .sb-b1) { display: none !important } }',
        '@container (min-width: 768px) and (max-width: 1023.98px) { .site .sb-b1, .site .site-flex-item:has(> .sb-b1) { display: none !important } }',
        '@container (max-width: 767.98px) { .site .sb-b1, .site .site-flex-item:has(> .sb-b1) { display: none !important } }',
      ].join('\n'),
    )
  })
})
