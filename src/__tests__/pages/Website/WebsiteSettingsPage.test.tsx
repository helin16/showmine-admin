import React from 'react'
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { vi } from 'vitest'
import WebsiteSettingsPage from '../../../Pages/Website/WebsiteSettingsPage'
import WebsiteService from '../../../Services/WebsiteService'
import message from '../../../Components/Form/message'
import { changeCompany } from '../../../Redux/reduxers/auth.slice'
import { renderWithProviders } from '../../testUtils'
import { stubMatchMedia } from '../../components/Access/domHelpers'

// The website settings page (specs/001-website-builder, US6, T064).
vi.mock('../../../Services/WebsiteService', () => ({
  default: { get: vi.fn(), update: vi.fn(), getImages: vi.fn(), checkDomains: vi.fn() },
}))
vi.mock('../../../Components/Form/message', () => ({ default: { error: vi.fn(), success: vi.fn() } }))
vi.mock('../../../Components/Website/MediaPicker', () => ({
  default: (props: { open: boolean; onPick: (images: object[]) => void }) =>
    props.open ? (
      <button onClick={() => props.onPick([{ id: 'img-2', url: 'https://cdn.test/2.png', fileName: 'two.png' }])}>
        pick (one)
      </button>
    ) : null,
}))
vi.mock('../../../Layouts/BackendPage', () => ({
  default: ({ children, ContentHeader }: { children: React.ReactNode; ContentHeader?: React.ReactNode }) => (
    <main>
      <header>{ContentHeader}</header>
      {children}
    </main>
  ),
}))

beforeAll(() => stubMatchMedia())

const company = { id: 'co-1', name: 'Acme', websiteBuilderEnabled: true }
const website = (extra = {}) => ({
  id: 'w-1',
  companyId: 'co-1',
  slug: 'acme',
  seo: { title: 'Acme', description: 'Bread' },
  subdomain: null,
  subdomainStatus: 'none',
  customDomain: null,
  customDomainStatus: 'none',
  hasUnpublishedChanges: false,
  updatedAt: 'w-time',
  ...extra,
})
const httpError = (status: number, data: object) =>
  Object.assign(new Error(`status ${status}`), { response: { status, data } })

const renderPage = (auth: object = { company, user: { id: 'u-1' } }) =>
  renderWithProviders(<WebsiteSettingsPage />, { state: { auth } })
const loaded = async (extra = {}, auth?: object) => {
  vi.mocked(WebsiteService.get).mockResolvedValue(website(extra) as never)
  const result = renderPage(auth)
  await screen.findByDisplayValue('Acme')
  return result
}
const saveBtn = () => screen.getByText('Save').closest('button') as HTMLButtonElement
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

describe('WebsiteSettingsPage', () => {
  test('with the builder off, shows the not-allowed panel and asks the API nothing', () => {
    renderPage({ company: { ...company, websiteBuilderEnabled: false } })
    expect(screen.getByText('Sorry, you are not authorized to access this page.')).toBeInTheDocument()
    expect(WebsiteService.get).not.toHaveBeenCalled()
  })

  // SMN-81: the ShowMine subdomain is made from the website name, so it is no field here.
  test('shows the saved settings, the domain state and that it is not served yet; no subdomain field', async () => {
    await loaded({
      subdomain: 'acme-shop',
      subdomainStatus: 'pending',
      customDomain: 'acme.com',
      customDomainStatus: 'failed',
    })
    expect(screen.getByLabelText('Search description')).toHaveValue('Bread')
    expect(screen.queryByLabelText('ShowMine subdomain')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Your own domain')).toHaveValue('acme.com')
    expect(screen.queryByText('State: pending')).not.toBeInTheDocument()
    expect(screen.getByText('State: failed')).toBeInTheDocument()
    expect(screen.getByText(/do not open the site yet/)).toBeInTheDocument()
    // Only staff can change the domain state.
    expect(screen.queryByLabelText('Domain state (ShowMine staff)')).not.toBeInTheDocument()
    expect(saveBtn()).toBeDisabled()
  })

  test('the text limits are shown and kept', async () => {
    await loaded()
    expect(screen.getByLabelText('Search title')).toHaveAttribute('maxLength', '70')
    expect(screen.getByLabelText('Search description')).toHaveAttribute('maxLength', '160')
    expect(screen.getByText('4 / 70')).toBeInTheDocument()
  })

  test('saves the SEO and domain, tidied, with the updatedAt it was loaded with', async () => {
    await loaded()
    type('Search title', 'Acme Bakery')
    type('Your own domain', ' WWW.Acme.com ')
    vi.mocked(WebsiteService.update).mockResolvedValue(
      website({ seo: { title: 'Acme Bakery', description: 'Bread' }, customDomain: 'www.acme.com' }) as never,
    )
    fireEvent.click(saveBtn())

    expect(WebsiteService.update).toHaveBeenCalledWith({
      seo: { title: 'Acme Bakery', description: 'Bread', imageAssetId: null, siteName: '', faviconAssetId: null },
      customDomain: 'www.acme.com',
      updatedAt: 'w-time',
    })
    await waitFor(() => expect(message.success).toHaveBeenCalledWith('Saved.'))
  })

  test('changing only the domain leaves the SEO out, and clearing it sends null', async () => {
    await loaded({ customDomain: 'acme.com', customDomainStatus: 'pending' })
    type('Your own domain', '')
    vi.mocked(WebsiteService.update).mockResolvedValue(website() as never)
    fireEvent.click(saveBtn())

    expect(WebsiteService.update).toHaveBeenCalledWith({ customDomain: null, updatedAt: 'w-time' })
  })

  test('typing during a save is kept', async () => {
    await loaded()
    type('Search title', 'First')
    let finish: (value: unknown) => void = () => undefined
    vi.mocked(WebsiteService.update).mockReturnValue(new Promise((resolve) => (finish = resolve)) as never)
    fireEvent.click(saveBtn())
    type('Search title', 'Second')
    await act(async () => finish(website({ seo: { title: 'First', description: 'Bread' } })))
    expect(screen.getByLabelText('Search title')).toHaveValue('Second')
    expect(saveBtn()).toBeEnabled()
  })

  test('emptying a field typed in is not a change, and unsaved changes warn before leaving', async () => {
    await loaded()
    const leaving = () => {
      const event = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(event)
      return event.defaultPrevented
    }
    expect(leaving()).toBe(false)
    type('Search description', 'Bread and cakes')
    expect(leaving()).toBe(true)
    type('Search description', 'Bread')
    expect(saveBtn()).toBeDisabled()
    expect(leaving()).toBe(false)
  })

  test('chooses and removes the sharing image', async () => {
    vi.mocked(WebsiteService.getImages).mockResolvedValue({
      data: [{ id: 'img-1', url: 'https://cdn.test/1.png', fileName: 'one.png' }],
    } as never)
    await loaded({ seo: { title: 'Acme', imageAssetId: 'img-1' } })
    expect(WebsiteService.getImages).toHaveBeenCalledWith(1, ['img-1'])
    const group = screen.getByRole('group', { name: 'Sharing image' })
    expect(await within(group).findByRole('img', { name: 'one.png' })).toBeInTheDocument()

    fireEvent.click(within(group).getByRole('button', { name: 'Change image' }))
    fireEvent.click(screen.getByRole('button', { name: 'pick (one)' }))
    expect(within(group).getByRole('img', { name: 'two.png' })).toBeInTheDocument()

    fireEvent.click(within(group).getByRole('button', { name: 'Remove image' }))
    expect(within(group).getByText('No image')).toBeInTheDocument()
    vi.mocked(WebsiteService.update).mockResolvedValue(website() as never)
    fireEvent.click(saveBtn())
    expect(WebsiteService.update).toHaveBeenCalledWith(
      expect.objectContaining({
        seo: { title: 'Acme', description: '', imageAssetId: null, siteName: '', faviconAssetId: null },
      }),
    )
  })

  // SMN-100: the site's name in page titles and its icon.
  test('sets the site name and chooses and removes the icon', async () => {
    vi.mocked(WebsiteService.getImages).mockResolvedValue({
      data: [
        { id: 'img-1', url: 'https://cdn.test/1.png', fileName: 'one.png' },
        { id: 'ico-1', url: 'https://cdn.test/i.png', fileName: 'icon.png' },
      ],
    } as never)
    await loaded({ seo: { title: 'Acme', imageAssetId: 'img-1', siteName: 'Acme Bread', faviconAssetId: 'ico-1' } })
    expect(WebsiteService.getImages).toHaveBeenCalledWith(1, ['img-1', 'ico-1'])
    const icon = screen.getByRole('group', { name: 'Site icon (browser tab)' })
    expect(await within(icon).findByRole('img', { name: 'icon.png' })).toBeInTheDocument()
    expect(
      within(screen.getByRole('group', { name: 'Sharing image' })).getByRole('img', { name: 'one.png' }),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('Site name in page titles')).toHaveAttribute('maxLength', '80')

    type('Site name in page titles', 'Acme - Fresh Bread')
    fireEvent.click(within(icon).getByRole('button', { name: 'Change image' }))
    fireEvent.click(screen.getByRole('button', { name: 'pick (one)' }))
    expect(within(icon).getByRole('img', { name: 'two.png' })).toBeInTheDocument()
    vi.mocked(WebsiteService.update).mockResolvedValue(website() as never)
    fireEvent.click(saveBtn())
    expect(WebsiteService.update).toHaveBeenCalledWith(
      expect.objectContaining({
        seo: {
          title: 'Acme',
          description: '',
          imageAssetId: 'img-1',
          siteName: 'Acme - Fresh Bread',
          faviconAssetId: 'img-2',
        },
      }),
    )
    fireEvent.click(within(icon).getByRole('button', { name: 'Remove image' }))
    expect(within(icon).getByText('No image')).toBeInTheDocument()
  })

  test('a missing sharing image is marked', async () => {
    vi.mocked(WebsiteService.getImages).mockResolvedValue({ data: [] } as never)
    await loaded({ seo: { title: 'Acme', imageAssetId: 'gone' } })
    expect(await screen.findByText('This image is missing. Choose another.')).toBeInTheDocument()
  })

  test.each([['Your own domain', 'acme', 'Enter a domain name such as www.example.com.']])(
    'a bad %s is stopped before sending',
    async (label, value, problem) => {
      await loaded()
      type(label, value)
      fireEvent.click(saveBtn())
      expect(screen.getByText(new RegExp(problem))).toBeInTheDocument()
      expect(screen.getByLabelText(label)).toHaveAttribute('aria-invalid', 'true')
      expect(WebsiteService.update).not.toHaveBeenCalled()
    },
  )

  test.each([['Your own domain', 'acme.com', 'That domain is taken.', 'That domain is used by another website.']])(
    'a taken %s is shown on its field',
    async (label, value, apiWords, shown) => {
      await loaded()
      type(label, value)
      vi.mocked(WebsiteService.update).mockRejectedValue(httpError(409, { message: apiWords }))
      fireEvent.click(saveBtn())
      expect(await screen.findByText(shown)).toBeInTheDocument()
      expect(screen.getByLabelText(label)).toHaveAttribute('aria-invalid', 'true')
    },
  )

  test('field problems from the API show on their fields, including SEO', async () => {
    await loaded()
    type('Search title', 'Changed')
    vi.mocked(WebsiteService.update).mockRejectedValue(
      httpError(400, {
        errors: [
          { path: 'seo.title', message: 'Text of at most 70 characters.' },
          { path: 'customDomain', message: 'Not one of our own addresses.' },
        ],
      }),
    )
    fireEvent.click(saveBtn())
    expect(await screen.findByText('Text of at most 70 characters.')).toBeInTheDocument()
    expect(screen.getByLabelText('Search title')).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByText('Not one of our own addresses.')).toBeInTheDocument()
  })

  test('a problem with no field on the page is reported', async () => {
    await loaded()
    type('Search title', 'Changed')
    vi.mocked(WebsiteService.update).mockRejectedValue(
      httpError(400, { errors: [{ path: 'updatedAt', message: 'The updatedAt the website was loaded with.' }] }),
    )
    fireEvent.click(saveBtn())
    await waitFor(() => expect(message.error).toHaveBeenCalledWith('The updatedAt the website was loaded with.'))
  })

  test('a save after someone else saved asks for a reload, which loads their version', async () => {
    await loaded()
    type('Search title', 'Mine')
    vi.mocked(WebsiteService.update).mockRejectedValue(
      httpError(409, { message: 'The website was changed by someone else. Reload and try again.' }),
    )
    fireEvent.click(saveBtn())
    expect(await screen.findByText(/Someone else changed the website/)).toBeInTheDocument()
    expect(saveBtn()).toBeDisabled()

    vi.mocked(WebsiteService.get).mockResolvedValue(website({ seo: { title: 'Theirs' } }) as never)
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }))
    expect(await screen.findByDisplayValue('Theirs')).toBeInTheDocument()
  })

  test('another failure is reported', async () => {
    await loaded()
    type('Search title', 'Mine')
    vi.mocked(WebsiteService.update).mockRejectedValue(httpError(500, { message: 'Server down' }))
    fireEvent.click(saveBtn())
    await waitFor(() => expect(message.error).toHaveBeenCalled())
  })

  test('a load failure can be retried', async () => {
    vi.mocked(WebsiteService.get).mockRejectedValueOnce(httpError(500, { message: 'Server down' }))
    renderPage()
    expect(await screen.findByText(/could not be loaded/)).toBeInTheDocument()
    vi.mocked(WebsiteService.get).mockResolvedValue(website() as never)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByDisplayValue('Acme')).toBeInTheDocument()
  })

  describe('a super admin', () => {
    const staff = { company, user: { id: 'u-1', isSuperAdmin: true } }

    test('sets the domain state, sent only when changed', async () => {
      await loaded({ customDomain: 'acme.com', customDomainStatus: 'pending' }, staff)
      const select = screen.getByLabelText('Domain state (ShowMine staff)')
      fireEvent.mouseDown(select)
      fireEvent.click(await screen.findByTitle('verified'))
      vi.mocked(WebsiteService.update).mockResolvedValue(
        website({ customDomain: 'acme.com', customDomainStatus: 'verified' }) as never,
      )
      fireEvent.click(saveBtn())

      expect(WebsiteService.update).toHaveBeenCalledWith({
        customDomain: 'acme.com',
        customDomainStatus: 'verified',
        updatedAt: 'w-time',
      })
      expect(await screen.findByText('State: verified')).toBeInTheDocument()
    })

    test('a new domain is sent without the state, so it waits to be checked', async () => {
      await loaded({ customDomain: 'acme.com', customDomainStatus: 'pending' }, staff)
      fireEvent.mouseDown(screen.getByLabelText('Domain state (ShowMine staff)'))
      fireEvent.click(await screen.findByTitle('verified'))
      type('Your own domain', 'shop.acme.com')
      vi.mocked(WebsiteService.update).mockResolvedValue(website() as never)
      fireEvent.click(saveBtn())
      expect(WebsiteService.update).toHaveBeenCalledWith({
        customDomain: 'shop.acme.com',
        updatedAt: 'w-time',
      })
    })

    test('has no state selector while no domain is recorded', async () => {
      await loaded({}, staff)
      expect(screen.queryByLabelText('Domain state (ShowMine staff)')).not.toBeInTheDocument()
    })

    test('leaves the state out when only other fields change', async () => {
      await loaded({ customDomain: 'acme.com', customDomainStatus: 'pending' }, staff)
      type('Search title', 'New')
      vi.mocked(WebsiteService.update).mockResolvedValue(website() as never)
      fireEvent.click(saveBtn())
      expect(vi.mocked(WebsiteService.update).mock.calls[0][0]).not.toHaveProperty('customDomainStatus')
    })
  })

  test('an answer for the company before a switch is dropped', async () => {
    const { store } = await loaded()
    type('Search title', 'Mine')
    let finish: (value: unknown) => void = () => undefined
    vi.mocked(WebsiteService.update).mockReturnValue(new Promise((resolve) => (finish = resolve)) as never)
    vi.mocked(WebsiteService.get).mockReturnValue(new Promise(() => undefined) as never)
    fireEvent.click(saveBtn())
    act(() => {
      store.dispatch(changeCompany({ company: { id: 'co-2', name: 'Other', websiteBuilderEnabled: true } }))
    })
    await act(async () => finish(website({ seo: { title: 'Mine' } })))
    expect(message.success).not.toHaveBeenCalled()
  })
})

// SMN-79 (specs/018-website-domains): while the API checks the addresses itself.
describe('WebsiteSettingsPage with domain checks on', () => {
  const on = (extra = {}) => ({
    domainChecksOn: true,
    addresses: { subdomain: 'https://acme-abc123.showmine66.com', reader: 'https://r.test/s/acme-abc123' },
    subdomain: 'acme-abc123',
    subdomainStatus: 'live',
    ...extra,
  })
  const records = [
    { type: 'A', name: 'acme.com', value: '139.84.200.204' },
    { type: 'CNAME', name: 'www.acme.com', value: 'r.showmine66.com', optional: true },
  ]

  test('a live subdomain is a link; the not-served note is gone; no Check now with nothing pending', async () => {
    await loaded(on())
    expect(screen.getByRole('link', { name: 'https://acme-abc123.showmine66.com' })).toHaveAttribute(
      'href',
      'https://acme-abc123.showmine66.com',
    )
    expect(screen.queryByText(/do not open the site yet/)).not.toBeInTheDocument()
    expect(screen.queryByText('Check now')).not.toBeInTheDocument()
  })

  test('a pending subdomain is no link and says why', async () => {
    await loaded(on({ subdomainStatus: 'pending', subdomainReason: 'not_published' }))
    expect(screen.queryByRole('link', { name: /acme-abc123/ })).not.toBeInTheDocument()
    expect(screen.getByText(/State: pending It opens once the website is published\./)).toBeInTheDocument()
    expect(screen.getByText('Check now')).toBeInTheDocument()
  })

  test('a pending own domain shows the records to add, the reason with its detail, and when it was checked', async () => {
    await loaded(
      on({
        customDomain: 'acme.com',
        customDomainStatus: 'pending',
        customDomainReason: 'wrong_address:1.2.3.4, 5.6.7.8',
        customDomainCheckedAt: '2026-12-02T01:00:00Z',
        customDomainRecords: records,
      }),
    )
    const table = screen.getByRole('table')
    expect(
      within(table)
        .getAllByRole('row')
        .map((row) => row.textContent),
    ).toStrictEqual([
      'TypeNamePoints to',
      'Aacme.com139.84.200.204Copy',
      'CNAMEwww.acme.com (optional: sends visitors on this name to your domain)r.showmine66.comCopy',
    ])
    expect(screen.getByText(/The domain points to 1\.2\.3\.4, 5\.6\.7\.8, not to ShowMine\./)).toBeInTheDocument()
    expect(screen.getByText(/Last checked .*2026/)).toBeInTheDocument()
    expect(screen.getByText('Remove any other A or AAAA record for this name.')).toBeInTheDocument()
    // Announced after "Check now".
    expect(screen.getByText(/The domain points to/).closest('[role="status"]')).not.toBeNull()
    expect(screen.getByText('State: pending').closest('[role="status"]')).not.toBeNull()
  })

  test('a www. domain has no A record to add, so no note about other A records', async () => {
    await loaded(
      on({
        customDomain: 'www.acme.com',
        customDomainStatus: 'pending',
        customDomainRecords: [
          { type: 'CNAME', name: 'www.acme.com', value: 'r.showmine66.com' },
          { type: 'A', name: 'acme.com', value: '139.84.200.204', optional: true },
        ],
      }),
    )
    expect(screen.queryByText('Remove any other A or AAAA record for this name.')).not.toBeInTheDocument()
  })

  test('Copy puts the value on the clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.assign(navigator, { clipboard: { writeText } })
    await loaded(on({ customDomain: 'acme.com', customDomainStatus: 'pending', customDomainRecords: records }))
    fireEvent.click(screen.getByLabelText('Copy the value for www.acme.com'))
    expect(writeText).toHaveBeenCalledWith('r.showmine66.com')
    await waitFor(() => expect(message.success).toHaveBeenCalledWith('Copied.'))
    writeText.mockRejectedValueOnce(new Error('no'))
    fireEvent.click(screen.getByLabelText('Copy the value for acme.com'))
    await waitFor(() =>
      expect(message.error).toHaveBeenCalledWith('Could not copy. Select the value and copy it yourself.'),
    )
  })

  test('Check now shows the new result; typing in the form is kept', async () => {
    await loaded(
      on({
        customDomain: 'acme.com',
        customDomainStatus: 'pending',
        customDomainReason: 'no_record',
        customDomainRecords: records,
      }),
    )
    let finish: (value: unknown) => void = () => undefined
    vi.mocked(WebsiteService.checkDomains).mockReturnValue(new Promise((resolve) => (finish = resolve)) as never)
    fireEvent.click(screen.getByText('Check now'))
    type('Search description', 'Cakes')
    await act(async () =>
      finish(website(on({ customDomain: 'acme.com', customDomainStatus: 'verified', customDomainRecords: records }))),
    )
    expect(await screen.findByText('State: verified')).toBeInTheDocument()
    expect(screen.queryByText(/No DNS record found yet/)).not.toBeInTheDocument()
    expect(screen.getByLabelText('Search description')).toHaveValue('Cakes')
  })

  test('Check now takes the result into an unchanged form, so it is not taken for an edit', async () => {
    await loaded(on({ customDomain: 'acme.com', customDomainStatus: 'pending', customDomainRecords: records }))
    vi.mocked(WebsiteService.checkDomains).mockResolvedValue(
      website(on({ customDomain: 'acme.com', customDomainStatus: 'verified', customDomainRecords: records })) as never,
    )
    fireEvent.click(screen.getByText('Check now'))
    expect(await screen.findByText('State: verified')).toBeInTheDocument()
    expect(saveBtn()).toBeDisabled()
  })

  test('a Check now failure is said', async () => {
    await loaded(on({ subdomainStatus: 'pending' }))
    vi.mocked(WebsiteService.checkDomains).mockRejectedValue(httpError(500, { message: 'Down.' }))
    fireEvent.click(screen.getByText('Check now'))
    await waitFor(() => expect(message.error).toHaveBeenCalled())
  })

  test('a failed domain says how to try again; an unknown reason shows as it is', async () => {
    await loaded(on({ customDomain: 'acme.com', customDomainStatus: 'failed', customDomainRecords: records }))
    expect(screen.getByText(/stopped checking this domain after 7 days/)).toBeInTheDocument()
    expect(screen.queryByText('Check now')).not.toBeInTheDocument()
  })

  test('an unknown reason code shows as it is', async () => {
    await loaded(on({ customDomain: 'acme.com', customDomainStatus: 'pending', customDomainReason: 'new_code:x' }))
    expect(screen.getByText('new_code:x')).toBeInTheDocument()
  })
})
