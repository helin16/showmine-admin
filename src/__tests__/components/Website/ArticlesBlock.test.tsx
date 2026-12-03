import React from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { vi } from 'vitest'
import SectionEditor from '../../../Components/Website/SectionEditors'
import { BLOCKS } from '../../../Components/Website/Canvas/canvasBlocks'
import CompanyService from '../../../Services/CompanyService'
import { renderWithProviders } from '../../testUtils'

// SMN-112 (specs/020-website-articles-source): an articles block lists another company's articles, by tags, between
// two days, newest or oldest first, 1 to 24 of them.
vi.mock('../../../Services/CompanyService', () => ({ default: { getAll: vi.fn() } }))
vi.mock('../../../Components/Website/MediaPicker', () => ({ default: () => null }))

const OWN = { id: 'own-1', name: '巴村教育中心' }

const renderEditor = (section: object) => {
  const onChange = vi.fn()
  renderWithProviders(
    <SectionEditor section={{ id: 's1', type: 'articles', count: 3, ...section } as never} onChange={onChange} />,
    { state: { auth: { company: OWN } } as never },
  )
  return onChange
}

beforeEach(() => {
  vi.mocked(CompanyService.getAll).mockResolvedValue({
    data: [OWN, { id: 'ngm-1', name: 'NGM' }, { id: 'abc-1', name: 'ABC' }],
  } as never)
})

const openSource = async () => {
  const select = screen.getByLabelText('Articles of')
  fireEvent.mouseDown(select)
  return select
}

describe('articles block (SMN-112)', () => {
  test('lists the editor companies, own first then by name, and picks another', async () => {
    const onChange = renderEditor({})
    await waitFor(() =>
      expect(CompanyService.getAll).toHaveBeenCalledWith({
        where: JSON.stringify({ isActive: true }),
        perPage: 9999,
        currentPage: 1,
      }),
    )
    await openSource()
    await waitFor(() =>
      expect(
        Array.from(document.querySelectorAll('.ant-select-item-option-content')).map((o) => o.textContent),
      ).toEqual(['巴村教育中心', 'ABC', 'NGM']),
    )
    fireEvent.click(screen.getByTitle('NGM'))
    expect(onChange).toHaveBeenLastCalledWith({ id: 's1', type: 'articles', count: 3, companyId: 'ngm-1' })
  })

  test('picking the own company leaves the source out', async () => {
    const onChange = renderEditor({ companyId: 'ngm-1' })
    await screen.findByTitle('NGM')
    await openSource()
    fireEvent.click(await screen.findByTitle('巴村教育中心'))
    expect(onChange).toHaveBeenLastCalledWith({ id: 's1', type: 'articles', count: 3 })
  })

  test('a saved source the editor cannot see is kept and shown by its id', async () => {
    renderEditor({ companyId: 'hidden-9' })
    expect(await screen.findByTitle('hidden-9')).toBeInTheDocument()
  })

  test('the company list failing leaves the own company', async () => {
    vi.mocked(CompanyService.getAll).mockRejectedValue(new Error('down'))
    renderEditor({})
    expect(await screen.findByTitle('巴村教育中心')).toBeInTheDocument()
  })

  test('a count from 1 to 24', () => {
    renderEditor({})
    const count = screen.getByLabelText('Number of articles (1 to 24)')
    expect(count).toHaveAttribute('aria-valuemin', '1')
    expect(count).toHaveAttribute('aria-valuemax', '24')
  })

  test('tags: typed ones are added, at most 5; the old single tag is shown and moved into the list', () => {
    const onChange = renderEditor({ tagName: 'events' })
    const input = screen.getByLabelText(/Only articles with any of these tags/)
    expect(screen.getByTitle('events')).toBeInTheDocument()
    fireEvent.change(input, { target: { value: 'news' } })
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' })
    expect(onChange).toHaveBeenLastCalledWith({ id: 's1', type: 'articles', count: 3, tagNames: ['events', 'news'] })
  })

  test('removing the last tag leaves both tag fields out', () => {
    const onChange = renderEditor({ tagNames: ['news'] })
    const remove = document.querySelector('.ant-select-selection-item-remove')
    expect(remove).not.toBeNull()
    fireEvent.click(remove as Element)
    expect(onChange).toHaveBeenLastCalledWith({ id: 's1', type: 'articles', count: 3 })
  })

  test('days: chosen days are saved, cleared ones left out', () => {
    const onChange = renderEditor({ to: '2026-12-31' })
    fireEvent.change(screen.getByLabelText('Published on or after (optional)'), { target: { value: '2026-01-01' } })
    expect(onChange).toHaveBeenLastCalledWith({
      id: 's1',
      type: 'articles',
      count: 3,
      to: '2026-12-31',
      from: '2026-01-01',
    })
    fireEvent.change(screen.getByLabelText('Published on or before (optional)'), { target: { value: '' } })
    expect(onChange).toHaveBeenLastCalledWith({ id: 's1', type: 'articles', count: 3 })
  })

  test('order: oldest is saved, newest is left out', () => {
    const onChange = renderEditor({})
    expect(screen.getByLabelText('Newest first')).toBeChecked()
    fireEvent.click(screen.getByLabelText('Oldest first'))
    expect(onChange).toHaveBeenLastCalledWith({ id: 's1', type: 'articles', count: 3, sort: 'oldest' })
  })

  test('the canvas says what the block lists', () => {
    const Articles = BLOCKS.articles
    const { container, rerender } = render(<Articles section={{ id: 'a', type: 'articles', count: 4 }} images={{}} />)
    expect(container).toHaveTextContent('The latest 4 articles show here.')
    expect(container).not.toHaveTextContent('Filtered')
    rerender(
      <Articles
        section={{
          id: 'a',
          type: 'articles',
          count: 4,
          companyId: 'ngm-1',
          tagNames: ['news', '活动'],
          from: '2026-01-01',
          sort: 'oldest',
        }}
        images={{}}
      />,
    )
    expect(container).toHaveTextContent(
      'Filtered: another company, tags news, 活动, published 2026-01-01 to …, oldest first.',
    )
  })
})
