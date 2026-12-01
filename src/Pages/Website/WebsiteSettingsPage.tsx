import React, { useEffect, useRef, useState } from 'react'
import moment from 'moment'
import { useSelector } from 'react-redux'
import { Input, Select } from 'antd'
import { RootState } from '../../Redux/makeReduxStore'
import { MENU_KEY_WEBSITE_SETTINGS } from '../../Components/Menu/MenuItems'
import BackendPage from '../../Layouts/BackendPage'
import BackendPageContentTitle from '../../Layouts/BackendPageContentTitle'
import InvalidAccessPanel from '../../Components/Error/InvalidAccessPanel'
import Alert from '../../Components/Form/Alert'
import Button from '../../Components/Form/Button'
import Card from '../../Components/Form/Card'
import Space from '../../Components/Form/Space'
import Spin from '../../Components/Form/Spin'
import message from '../../Components/Form/message'
import SeoFields from '../../Components/Website/SeoFields'
import translate from '../../i18n/translate'
import WebsiteService from '../../Services/WebsiteService'
import Utils from '../../Services/Utils'
import IAsset from '../../Types/Asset/IAsset'
import IWebsite, {
  CUSTOM_DOMAIN_PATTERN,
  CUSTOM_DOMAIN_STATUSES,
  DOMAIN_REASONS,
  IFieldError,
  IWebsiteSeo,
  splitReason,
  toSeo,
} from '../../Types/Website/IWebsite'

// The website's settings (specs/001-website-builder, US6, T067): the site's SEO and its own domain. The ShowMine
// subdomain is made from the website name (SMN-81). SMN-79 (specs/018-website-domains): while the API's domain checks
// are on, the page shows the DNS records to add, why an address is not ready yet, and "Check now"; ShowMine serves
// both addresses once they are ready. Off, they are recorded only and staff set the state, as before.

// Why an address is not ready, in the user's language; an unknown code is shown as it is.
const reasonText = (reason: string) => {
  const { code, detail } = splitReason(reason)
  return DOMAIN_REASONS.includes(code) ? translate(`website-domain-reason-${code}`, { detail }) : reason
}
type iForm = { seo: IWebsiteSeo; customDomain: string; customDomainStatus?: string }
type iState = {
  loading: boolean
  website?: IWebsite
  form?: iForm
  loadError?: string
  // Problems by field: seo.title, customDomain...
  errors: { [path: string]: string }
  saving: boolean
  checking: boolean
  isStale: boolean
  images: { [assetId: string]: IAsset | null }
  count: number
}
const initState: iState = {
  loading: false,
  errors: {},
  saving: false,
  checking: false,
  isStale: false,
  images: {},
  count: 0,
}

// The API's own words for an address another website has.
const DOMAIN_TAKEN = 'That domain is taken.'

// The fields that show their own problems.
const SHOWN_PATHS = [
  'seo.title',
  'seo.description',
  'seo.imageAssetId',
  'seo.siteName',
  'seo.faviconAssetId',
  'customDomain',
  'customDomainStatus',
]

const toForm = (website: IWebsite): iForm => ({
  seo: toSeo(website.seo, true),
  customDomain: website.customDomain || '',
  customDomainStatus: website.customDomainStatus,
})
const isSame = (a?: object, b?: object) => JSON.stringify(a) === JSON.stringify(b)

const WebsiteSettingsPage = () => {
  const { company, user } = useSelector((s: RootState) => s.auth)
  const isOn = company?.websiteBuilderEnabled === true
  const isSuperAdmin = user?.isSuperAdmin === true
  const [state, setState] = useState(initState)
  const companyIdRef = useRef(company?.id)
  companyIdRef.current = company?.id

  useEffect(() => {
    if (!isOn) return
    let isCurrent = true
    setState((s) => ({ ...s, loading: true, loadError: undefined, isStale: false, errors: {}, website: undefined }))
    WebsiteService.get()
      .then((website) => {
        if (!isCurrent) return
        setState((s) => ({ ...s, website, form: toForm(website) }))
        // The sharing image and the icon (SMN-100).
        const imageIds = [website.seo?.imageAssetId, website.seo?.faviconAssetId].filter((id): id is string => !!id)
        if (imageIds.length > 0) {
          // The thumbnails only: a failure leaves them loading, and saving still works.
          WebsiteService.getImages(1, imageIds)
            .then(({ data }) => {
              if (!isCurrent) return
              const found = Object.fromEntries(
                imageIds.map((id) => [id, data.find((asset) => `${asset.id}` === id) ?? null]),
              )
              setState((s) => ({ ...s, images: { ...s.images, ...found } }))
            })
            .catch(() => undefined)
        }
      })
      .catch((err) => isCurrent && setState((s) => ({ ...s, form: undefined, loadError: Utils.getErrorMessage(err) })))
      .finally(() => isCurrent && setState((s) => ({ ...s, loading: false })))
    return () => {
      isCurrent = false
    }
  }, [isOn, company?.id, state.count])

  const isDirty = !!state.form && !!state.website && !isSame(state.form, toForm(state.website))

  // Closing or reloading the tab with unsaved changes asks first.
  useEffect(() => {
    if (!isDirty) return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [isDirty])

  const reload = () => setState((s) => ({ ...s, count: s.count + 1 }))
  const setForm = (changes: Partial<iForm>) => setState((s) => (s.form ? { ...s, form: { ...s.form, ...changes } } : s))

  const save = () => {
    const { form, website } = state
    if (!form || !website) return
    const customDomain = form.customDomain.trim().toLowerCase()
    const errors: { [path: string]: string } = {
      ...(customDomain === '' || CUSTOM_DOMAIN_PATTERN.test(customDomain)
        ? {}
        : { customDomain: translate('website-domain-bad') }),
    }
    if (Object.keys(errors).length > 0) {
      setState((s) => ({ ...s, errors }))
      return
    }
    const companyId = company?.id
    const isSameCompany = () => companyIdRef.current === companyId
    setState((s) => ({ ...s, saving: true, errors: {} }))
    WebsiteService.update({
      // Sent only when changed: an SEO change counts as something to publish.
      ...(isSame(form.seo, toSeo(website.seo, true)) ? {} : { seo: form.seo }),
      customDomain: customDomain || null,
      // Only staff may send it, only a change, and only for the saved domain: a new domain is pending until checked.
      ...(isSuperAdmin &&
      form.customDomainStatus !== website.customDomainStatus &&
      customDomain !== '' &&
      customDomain === website.customDomain
        ? { customDomainStatus: form.customDomainStatus }
        : {}),
      updatedAt: website.updatedAt,
    })
      .then((saved) => {
        if (!isSameCompany()) return
        // Typing that went on during the save is kept: the saved settings replace the form only if it is unchanged.
        setState((s) => ({ ...s, website: saved, form: isSame(s.form, form) ? toForm(saved) : s.form }))
        message.success(translate('website-saved'))
      })
      .catch((err) => {
        if (!isSameCompany()) return
        const { status, data } = err?.response || {}
        const fieldErrors = Object.fromEntries(((data?.errors || []) as IFieldError[]).map((e) => [e.path, e.message]))
        if (Object.keys(fieldErrors).length > 0) {
          setState((s) => ({ ...s, errors: fieldErrors }))
          // A problem with no field on the page is said out loud instead.
          const unshown = Object.entries(fieldErrors).filter(([path]) => !SHOWN_PATHS.includes(path))
          if (unshown.length > 0) {
            message.error(unshown.map(([, problem]) => problem).join(' '))
          }
        } else if (status === 409 && data?.message === DOMAIN_TAKEN) {
          setState((s) => ({ ...s, errors: { customDomain: translate('website-domain-taken') } }))
        } else if (status === 409) {
          // Another admin saved first: their change is kept, and this one waits for a reload.
          setState((s) => ({ ...s, isStale: true }))
        } else {
          message.error(Utils.getErrorMessage(err))
        }
      })
      .finally(() => setState((s) => ({ ...s, saving: false })))
  }

  // "Check now": the API checks at most once a minute and otherwise answers with the last result.
  const checkNow = () => {
    const companyId = company?.id
    setState((s) => ({ ...s, checking: true }))
    WebsiteService.checkDomains()
      .then((checked) => {
        if (companyIdRef.current !== companyId) return
        // As after a save: typing in the form is kept.
        setState((s) => ({
          ...s,
          website: checked,
          form: s.website && isSame(s.form, toForm(s.website)) ? toForm(checked) : s.form,
        }))
      })
      .catch((err) => companyIdRef.current === companyId && message.error(Utils.getErrorMessage(err)))
      .finally(() => setState((s) => ({ ...s, checking: false })))
  }

  const copy = (text: string) =>
    navigator.clipboard
      .writeText(text)
      .then(() => message.success(translate('website-domain-copied')))
      .catch(() => message.error(translate('website-domain-copy-failed')))

  const fieldError = (path: string) =>
    state.errors[path] ? (
      <div id={`website-${path}-error`} role={'alert'} className={'ant-form-item-explain-error'}>
        {state.errors[path]}
      </div>
    ) : null

  const addressField = (field: 'customDomain', maxLength: number, status: string) => (
    <div>
      <label htmlFor={`website-${field}`}>{translate(`website-${field}`)}</label>
      <Input
        id={`website-${field}`}
        value={state.form?.[field]}
        maxLength={maxLength}
        status={state.errors[field] ? 'error' : undefined}
        aria-invalid={state.errors[field] ? true : undefined}
        aria-describedby={
          state.errors[field] ? `website-${field}-help website-${field}-error` : `website-${field}-help`
        }
        onChange={(e) => setForm({ [field]: e.target.value })}
      />
      <div id={`website-${field}-help`}>{translate(`website-${field}-help`)}</div>
      {fieldError(field)}
      {/* A status region, so a screen reader hears a new state after "Check now". */}
      <div role={'status'}>
        {translate('website-address-state', { state: translate(`website-address-state-${status}`) })}
      </div>
    </div>
  )

  const getContent = () => {
    if (state.loadError) {
      return (
        <Alert
          type={'error'}
          message={translate('website-load-failed', { message: state.loadError })}
          action={<Button onClick={reload}>{translate('retry')}</Button>}
        />
      )
    }
    const { form, website } = state
    if (!form || !website) return null
    const seoErrors = Object.fromEntries(
      Object.entries(state.errors)
        .filter(([path]) => path.startsWith('seo.'))
        .map(([path, problem]) => [path.slice(4), problem]),
    )
    return (
      <Space orientation={'vertical'} style={{ width: '100%' }}>
        {state.isStale ? (
          <Alert
            type={'warning'}
            message={translate('website-stale')}
            action={<Button onClick={reload}>{translate('website-reload')}</Button>}
          />
        ) : null}
        <Card title={translate('website-seo')}>
          <SeoFields
            idPrefix={'website-seo'}
            seo={form.seo}
            help={translate('website-seo-site-help')}
            site
            errors={seoErrors}
            images={state.images}
            onImagesPicked={(assets) =>
              setState((s) => ({
                ...s,
                images: { ...s.images, ...Object.fromEntries(assets.map((asset) => [`${asset.id}`, asset])) },
              }))
            }
            onChange={(seo) => setForm({ seo })}
          />
        </Card>
        <Card title={translate('website-addresses')}>
          <Space orientation={'vertical'} style={{ width: '100%' }}>
            {website.domainChecksOn ? null : (
              <Alert type={'info'} message={translate('website-addresses-not-served')} />
            )}
            {website.domainChecksOn && website.addresses?.subdomain ? (
              <div id={'website-subdomain'}>
                <div>{translate('website-address-subdomain')}</div>
                {website.subdomainStatus === 'live' ? (
                  <a href={website.addresses.subdomain} target={'_blank'} rel={'noopener noreferrer'}>
                    {website.addresses.subdomain}
                  </a>
                ) : (
                  <span>{website.addresses.subdomain}</span>
                )}
                <div role={'status'}>
                  {translate('website-address-state', {
                    state: translate(`website-address-state-${website.subdomainStatus || 'none'}`),
                  })}
                  {website.subdomainStatus === 'pending' && website.subdomainReason
                    ? ` ${reasonText(website.subdomainReason)}`
                    : ''}
                </div>
              </div>
            ) : null}
            {addressField('customDomain', 253, website.customDomainStatus || 'none')}
            {website.domainChecksOn && website.customDomainRecords ? (
              <div>
                <div id={'website-domain-records-help'}>{translate('website-domain-records')}</div>
                <table aria-describedby={'website-domain-records-help'} className={'website-domain-records'}>
                  <thead>
                    <tr>
                      <th scope={'col'}>{translate('website-domain-record-type')}</th>
                      <th scope={'col'}>{translate('website-domain-record-name')}</th>
                      <th scope={'col'}>{translate('website-domain-record-value')}</th>
                      <th scope={'col'} />
                    </tr>
                  </thead>
                  <tbody>
                    {website.customDomainRecords.map((record) => (
                      <tr key={record.name}>
                        <td>{record.type}</td>
                        <td>
                          {record.name}
                          {record.optional ? ` ${translate('website-domain-record-optional')}` : ''}
                        </td>
                        <td>
                          <code>{record.value}</code>
                        </td>
                        <td>
                          <Button
                            size={'small'}
                            aria-label={translate('website-domain-copy-value', { name: record.name })}
                            onClick={() => copy(record.value)}
                          >
                            {translate('website-domain-copy')}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {website.customDomainRecords.some((record) => record.type === 'A' && !record.optional) ? (
                  <div>{translate('website-domain-records-a-only')}</div>
                ) : null}
              </div>
            ) : null}
            {website.domainChecksOn && website.customDomain && website.customDomainStatus === 'pending' ? (
              <div id={'website-domain-reason'} role={'status'}>
                {website.customDomainReason ? reasonText(website.customDomainReason) : null}
                {website.customDomainCheckedAt
                  ? ` ${translate('website-domain-checked', { time: moment(website.customDomainCheckedAt).format('lll') })}`
                  : null}
              </div>
            ) : null}
            {website.domainChecksOn && website.customDomain && website.customDomainStatus === 'failed' ? (
              <Alert type={'warning'} message={translate('website-domain-failed-help')} />
            ) : null}
            {website.domainChecksOn &&
            (website.subdomainStatus === 'pending' ||
              (!!website.customDomain && website.customDomainStatus === 'pending')) ? (
              <div>
                <Button onClick={checkNow} loading={state.checking}>
                  {translate('website-domain-check-now')}
                </Button>
              </div>
            ) : null}
            {isSuperAdmin && website.customDomain ? (
              <div>
                <label htmlFor={'website-customDomainStatus'}>{translate('website-domain-state-set')}</label>
                <Select
                  id={'website-customDomainStatus'}
                  value={form.customDomainStatus}
                  style={{ minWidth: 180 }}
                  onChange={(customDomainStatus: string) => setForm({ customDomainStatus })}
                  options={CUSTOM_DOMAIN_STATUSES.map((status) => ({
                    value: status,
                    label: translate(`website-address-state-${status}`),
                  }))}
                />
                {fieldError('customDomainStatus')}
              </div>
            ) : null}
          </Space>
        </Card>
        <Card>
          <Button type={'primary'} onClick={save} loading={state.saving} disabled={state.isStale || !isDirty}>
            {translate('website-save')}
          </Button>
        </Card>
      </Space>
    )
  }

  return (
    <BackendPage
      selectedMenu={MENU_KEY_WEBSITE_SETTINGS}
      ContentHeader={<BackendPageContentTitle title={translate('website-settings')} />}
    >
      {isOn ? <Spin spinning={state.loading}>{getContent()}</Spin> : <InvalidAccessPanel />}
    </BackendPage>
  )
}

export default WebsiteSettingsPage
