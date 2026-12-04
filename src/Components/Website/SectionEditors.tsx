import React, { useEffect, useRef, useState } from 'react'
import { Checkbox, Input, InputNumber, Radio, Select } from 'antd'
import { useSelector } from 'react-redux'
import { RootState } from '../../Redux/makeReduxStore'
import CompanyService from '../../Services/CompanyService'
import ICompany from '../../Types/Company/ICompany'
import Button from '../Form/Button'
import RichTextEditor from '../Form/RichTextEditor'
import MediaPicker from './MediaPicker'
import StyleFields from './StyleFields'
import IAsset from '../../Types/Asset/IAsset'
import Space from '../Form/Space'
import PopConfirm from '../Form/Popconfirm'
import BlockPalette from './Canvas/BlockPalette'
import { flattenBlocks, getBlocks } from './sectionTree'
import translate from '../../i18n/translate'
import {
  BASES,
  BLOCK_STYLE_RANGES,
  DEVICE_STYLE_RANGES,
  STYLE_DEVICES,
  CLASS_NAME_MAX,
  CLASS_NAMES,
  ANCHOR,
  IWebsiteSection,
  MAX_ROW_BLOCKS,
  ROW_OPTIONS,
  HEADING_CUSTOM_RANGE,
  SPACE_CUSTOM_RANGE,
} from '../../Types/Website/IWebsite'

// One editor per section type (specs/001-website-builder, data-model "Section", US2 T035, US5 T062). Limits match the
// API's. Images are chosen from the company's website images with the media picker.

export const ADDABLE_SECTION_TYPES = [
  'hero',
  'split',
  'cards',
  'pricing',
  'text',
  'image',
  'gallery',
  'contact',
  'map',
  'form',
  'articles',
  'row',
  'buttons',
  'tile',
  'space',
  'heading',
]
export const MAX_GALLERY_IMAGES = 24
export const MAX_CARDS = 12
export const MAX_PLANS = 4
export const MAX_FEATURES = 10
export const MAX_FEATURE_LENGTH = 100

type iGalleryImage = { assetId: string; alt?: string }
// A card of a card grid (specs/005-website-blocks, slice 88b).
type iCard = { imageAssetId?: string; title?: string; text?: string; link?: string }
const getCards = (section: IWebsiteSection) => (Array.isArray(section.items) ? (section.items as iCard[]) : [])
// A plan of a pricing block (spec 005, slice 88c).
type iPlan = {
  name?: string
  price?: string
  period?: string
  features?: string[]
  buttonText?: string
  buttonUrl?: string
  highlight?: boolean
}
const getPlans = (section: IWebsiteSection) => (Array.isArray(section.plans) ? (section.plans as iPlan[]) : [])
const MAP_HEIGHTS = ['small', 'medium', 'large']

// Every image id a page's sections use, those of blocks inside rows too.
export const getImageIds = (sections: IWebsiteSection[]) =>
  Array.from(
    new Set(
      flattenBlocks(sections).flatMap((section) => [
        ...(typeof section.imageAssetId === 'string' ? [section.imageAssetId] : []),
        ...(typeof section.assetId === 'string' ? [section.assetId] : []),
        ...(Array.isArray(section.images) ? (section.images as iGalleryImage[]).map((image) => image.assetId) : []),
        ...getCards(section).flatMap((card) => (typeof card?.imageAssetId === 'string' ? [card.imageAssetId] : [])),
      ]),
    ),
  )

export const newSection = (type: string): IWebsiteSection => {
  const id = crypto.randomUUID()
  switch (type) {
    case 'hero':
      return { id, type, heading: '' }
    case 'split':
      return { id, type, heading: '', imageSide: 'left' }
    case 'cards':
      return { id, type, columns: '3', items: [{}] }
    case 'pricing':
      return { id, type, plans: [{ name: '', price: '' }] }
    case 'map':
      return { id, type, height: 'medium' }
    case 'form':
      return { id, type, heading: '' }
    case 'text':
      return { id, type, html: '' }
    case 'contact':
      return { id, type, showPhone: true, showEmail: true, showAddress: true }
    case 'image':
      return { id, type }
    case 'gallery':
      return { id, type, images: [] }
    case 'row':
      return { id, type, blocks: [] }
    case 'buttons':
    case 'tile':
    case 'space':
      return { id, type }
    case 'heading':
      return { id, type, title: '' }
    default:
      return { id, type: 'articles', count: 3 }
  }
}

const HUBSPOT_PATTERNS: [string, RegExp][] = [
  ['hubspotPortalId', /^[0-9]{1,12}$/],
  ['hubspotFormId', /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i],
  // Not a field the visitor fills, which it would overwrite.
  ['hubspotMessageField', /^(?!(?:email|firstname|lastname)$)[a-z0-9_]{1,100}$/],
]

const getProtocol = (value: string) => {
  try {
    return new URL(value).protocol
  } catch {
    return null
  }
}

// Web, email or phone links, a page of the same site, or a block on the page (#anchor, SMN-113): the API's rule.
export const isLink = (value: string) =>
  /^\/[a-z0-9-]{1,40}$/.test(value) ||
  (value.startsWith('#') && ANCHOR.test(value.slice(1))) ||
  ['http:', 'https:', 'mailto:', 'tel:'].includes(`${getProtocol(value)}`)

// The text editor without image, video or embed buttons: their uploads would not be website images.
const TEXT_TOOLBAR =
  'undo redo | formatselect | bold italic forecolor | alignleft aligncenter alignright | bullist numlist | link removeformat'
const TEXT_PLUGINS = ['advlist', 'autolink', 'lists', 'link', 'paste', 'autoresize']

type iField = { label: string; error?: string; id: string; children: React.ReactNode }
// SMN-112 (specs/020-website-articles-source): an articles block's limits, as the API's.
export const ARTICLES_COUNT = { min: 1, max: 24 }
export const MAX_ARTICLE_TAGS = 5

// The companies an articles block may list: the editor's own (staff: every company), this one first. It is left out
// of the block, which then lists the website's company, as blocks saved before do.
const SourceCompany = ({ id, value, onChange }: { id: string; value?: string; onChange: (id?: string) => void }) => {
  const { company } = useSelector((s: RootState) => s.auth)
  const [companies, setCompanies] = useState<ICompany[]>([])
  useEffect(() => {
    let isCanceled = false
    CompanyService.getAll({ where: JSON.stringify({ isActive: true }), perPage: 9999, currentPage: 1 })
      .then((resp) => {
        if (!isCanceled) setCompanies(resp.data || [])
      })
      // The list stays as it is: the block's own company, and its saved source.
      .catch(() => undefined)
    return () => {
      isCanceled = true
    }
  }, [])
  const own = `${company?.id || ''}`
  const options = [
    { value: own, label: `${company?.name || ''}` },
    ...companies
      .filter((item) => `${item.id}` !== own)
      .map((item) => ({ value: `${item.id}`, label: `${item.name}` }))
      .sort((a, b) => a.label.localeCompare(b.label)),
  ]
  // A saved source the editor cannot see (another editor chose it) is still shown, by its id.
  if (value && !options.some((option) => option.value === value)) {
    options.push({ value, label: value })
  }
  return (
    <Select
      id={id}
      showSearch={{ optionFilterProp: 'label' }}
      value={value || own}
      options={options}
      style={{ width: '100%' }}
      onChange={(next: string) => onChange(next === own ? undefined : next)}
    />
  )
}

const Field = ({ label, error, id, children }: iField) => (
  <div className={'website-section-field'}>
    <label htmlFor={id}>{label}</label>
    {children}
    {error ? (
      <div id={`${id}-error`} role={'alert'} className={'ant-form-item-explain-error'}>
        {error}
      </div>
    ) : null}
  </div>
)

type iSectionEditor = {
  section: IWebsiteSection
  onChange: (section: IWebsiteSection) => void
  // Problems by field name, from the API or the checks here.
  errors?: { [field: string]: string }
  // The page's images by id: null when one is no longer among the website images.
  images?: { [assetId: string]: IAsset | null }
  // Images just picked, so the page can show them.
  onImagesPicked?: (assets: IAsset[]) => void
  // Nested editing (spec 010): how many rows hold this block (0 on the page), for the row's blocks to open one.
  parents?: number
  onSelect?: (id: string) => void
  // False when the page (or the shared list) has no room for another block.
  canAdd?: boolean
  // The shared block's pages to choose from (the Layout page): the "Show on" checkboxes.
  pages?: { id: string; title: string }[]
}

// An image of a section: its thumbnail, or a note that it is missing.
export const Thumbnail = ({ id, images }: { id: string; images: { [assetId: string]: IAsset | null } }) => {
  const image = images[id]
  if (image === undefined) return <span>{translate('website-image-loading')}</span>
  if (image === null) return <span className={'ant-form-item-explain-error'}>{translate('website-image-missing')}</span>
  return <img src={image.url} alt={image.fileName} style={{ maxWidth: 160, maxHeight: 100 }} />
}

const TypeEditor = ({
  section,
  onChange,
  errors = {},
  images = {},
  onImagesPicked,
  parents = 0,
  onSelect,
  canAdd,
}: iSectionEditor) => {
  // Which image the picker is choosing: a single field, or more for the gallery.
  // The image being picked: a field, the gallery, or the card at an index.
  const [picking, setPicking] = useState<'imageAssetId' | 'assetId' | 'images' | number>()
  // Read by screen readers after a gallery image moves.
  const [announcement, setAnnouncement] = useState('')
  const picked = (assets: IAsset[]) => {
    onImagesPicked?.(assets)
    if (picking === 'images') {
      const old = (section.images as iGalleryImage[]) || []
      onChange({ ...section, images: [...old, ...assets.map((asset) => ({ assetId: `${asset.id}` }))] })
    } else if (typeof picking === 'number') {
      onChange({
        ...section,
        items: getCards(section).map((card, i) =>
          i === picking ? { ...card, imageAssetId: `${assets[0].id}` } : card,
        ),
      })
    } else if (picking) {
      onChange({ ...section, [picking]: `${assets[0].id}` })
    }
    setPicking(undefined)
  }
  const picker = (
    <MediaPicker
      open={picking !== undefined}
      multiple={picking === 'images'}
      max={MAX_GALLERY_IMAGES - ((section.images as iGalleryImage[]) || []).length}
      onCancel={() => setPicking(undefined)}
      onPick={picked}
    />
  )
  // A single image field: thumbnail, choose or change, and remove when it is optional.
  const imageField = (name: 'imageAssetId' | 'assetId', label: string, isOptional: boolean) => {
    const id = typeof section[name] === 'string' ? `${section[name]}` : ''
    return (
      // A group named by its label, so the buttons keep their own names.
      <div key={name} role={'group'} aria-label={label} className={'website-section-field'}>
        <div>{label}</div>
        <Space wrap>
          {id ? <Thumbnail id={id} images={images} /> : <span>{translate('website-image-none')}</span>}
          <Button onClick={() => setPicking(name)}>
            {translate(id ? 'website-image-change' : 'website-image-choose')}
          </Button>
          {id && isOptional ? (
            <Button
              onClick={() => {
                const next = { ...section }
                delete next[name]
                onChange(next)
              }}
            >
              {translate('website-image-remove')}
            </Button>
          ) : null}
        </Space>
        {errors[name] ? (
          <div role={'alert'} className={'ant-form-item-explain-error'}>
            {errors[name]}
          </div>
        ) : null}
      </div>
    )
  }
  const set = (field: string, value: unknown) => {
    const next = { ...section, [field]: value }
    // An empty optional field is left out, as the API refuses an empty link.
    if (value === '' || value === null || value === undefined) {
      delete next[field]
    }
    onChange(next)
  }
  const fieldId = (field: string) => `${section.id}-${field}`
  // A yes/no choice; off removes the key, as noEmail does.
  const flag = (name: string, label: string) => (
    <Checkbox checked={section[name] === true} onChange={(e) => set(name, e.target.checked || undefined)}>
      {translate(label)}
    </Checkbox>
  )
  const text = (field: string, max: number, multiLine = false) => {
    const props = {
      id: fieldId(field),
      value: `${section[field] ?? ''}`,
      maxLength: max,
      status: errors[field] ? ('error' as const) : undefined,
      'aria-invalid': errors[field] ? true : undefined,
      'aria-describedby': errors[field] ? `${fieldId(field)}-error` : undefined,
    }
    return multiLine ? (
      <Input.TextArea {...props} autoSize={{ minRows: 2 }} onChange={(e) => set(field, e.target.value)} />
    ) : (
      <Input {...props} onChange={(e) => set(field, e.target.value)} />
    )
  }
  const field = (name: string, label: string, control: React.ReactNode) => (
    <Field key={name} id={fieldId(name)} label={label} error={errors[name]}>
      {control}
    </Field>
  )

  // A band's buttons (spec 005): the first, a second and a small note under them.
  const buttonFields = (
    <>
      {field('buttonText', translate('website-section-button-text'), text('buttonText', 40))}
      {field('buttonUrl', translate('website-section-button-url'), text('buttonUrl', 2000))}
      {field('button2Text', translate('website-section-button2-text'), text('button2Text', 40))}
      {field('button2Url', translate('website-section-button2-url'), text('button2Url', 2000))}
      {field('note', translate('website-section-note'), text('note', 200))}
    </>
  )

  switch (section.type) {
    case 'hero':
      return (
        <Space orientation={'vertical'} style={{ width: '100%' }}>
          {field('heading', translate('website-section-heading'), text('heading', 120))}
          {imageField('imageAssetId', translate('website-section-hero-image'), true)}
          {picker}
          {field('subheading', translate('website-section-subheading'), text('subheading', 300, true))}
          {buttonFields}
          {flag('fullWidth', 'website-section-full-width')}
          {flag('darkText', 'website-section-dark-text')}
          <FitImage section={section} onChange={onChange} url={images[`${section.imageAssetId}`]?.url} />
        </Space>
      )
    // Image beside text (specs/005-website-blocks, slice 88a).
    case 'split':
      return (
        <Space orientation={'vertical'} style={{ width: '100%' }}>
          {field('heading', translate('website-section-heading'), text('heading', 120))}
          {field('text', translate('website-section-plain-text'), text('text', 1000, true))}
          {imageField('imageAssetId', translate('website-section-image'), false)}
          {picker}
          {field('imageAlt', translate('website-section-alt'), text('imageAlt', 200))}
          <div>
            <div id={fieldId('imageSide')}>{translate('website-section-image-side')}</div>
            <Radio.Group
              aria-labelledby={fieldId('imageSide')}
              value={section.imageSide === 'right' ? 'right' : 'left'}
              onChange={(e) => set('imageSide', e.target.value)}
            >
              <Radio value={'left'}>{translate('website-section-image-left')}</Radio>
              <Radio value={'right'}>{translate('website-section-image-right')}</Radio>
            </Radio.Group>
          </div>
          {/* SMN-105: as the original site, the text first on a phone. */}
          {flag('imageBelow', 'website-section-image-below')}
          {buttonFields}
        </Space>
      )
    // Card grid (specs/005-website-blocks, slice 88b).
    case 'cards': {
      const cards = getCards(section)
      const setCards = (next: iCard[]) => onChange({ ...section, items: next })
      const setCard = (index: number, name: keyof iCard, value?: string) =>
        setCards(
          cards.map((card, i) => {
            if (i !== index) return card
            const next = { ...card, [name]: value }
            // An empty field is left out, as the API refuses an empty link.
            if (!value) delete next[name]
            return next
          }),
        )
      const moveCard = (index: number, by: number) => {
        const next = [...cards]
        const [card] = next.splice(index, 1)
        next.splice(index + by, 0, card)
        setCards(next)
        setAnnouncement(translate('website-card-moved', { number: index + by + 1 }))
      }
      const cardText = (
        index: number,
        name: 'title' | 'text' | 'link',
        label: string,
        max: number,
        multiLine = false,
      ) => {
        const id = fieldId(`items-${index}-${name}`)
        const error = errors[`items[${index}].${name}`]
        const props = {
          id,
          value: `${cards[index][name] ?? ''}`,
          maxLength: max,
          status: error ? ('error' as const) : undefined,
          'aria-invalid': error ? true : undefined,
          'aria-describedby': error ? `${id}-error` : undefined,
        }
        return (
          <Field id={id} label={label} error={error}>
            {multiLine ? (
              <Input.TextArea
                {...props}
                autoSize={{ minRows: 2 }}
                onChange={(e) => setCard(index, name, e.target.value)}
              />
            ) : (
              <Input {...props} onChange={(e) => setCard(index, name, e.target.value)} />
            )}
          </Field>
        )
      }
      const columns = ['2', '3', '4'].includes(`${section.columns}`) ? `${section.columns}` : '3'
      return (
        <Space orientation={'vertical'} style={{ width: '100%' }}>
          {field('heading', translate('website-section-heading'), text('heading', 120))}
          {field('intro', translate('website-section-intro'), text('intro', 500, true))}
          <div>
            <div id={fieldId('columns')}>{translate('website-section-columns')}</div>
            <Radio.Group
              aria-labelledby={fieldId('columns')}
              value={columns}
              onChange={(e) => set('columns', e.target.value)}
            >
              {['2', '3', '4'].map((count) => (
                <Radio key={count} value={count}>
                  {count}
                </Radio>
              ))}
            </Radio.Group>
          </div>
          <Checkbox
            checked={section.boxed === true}
            onChange={(e) => onChange({ ...section, boxed: e.target.checked })}
          >
            {translate('website-section-boxed')}
          </Checkbox>
          {cards.map((card, index) => {
            const name = translate('website-card-number', { number: index + 1 })
            const imageError = errors[`items[${index}].imageAssetId`]
            return (
              // eslint-disable-next-line react/no-array-index-key
              <div key={index} role={'group'} aria-label={name} className={'website-card-editor'}>
                <strong>{name}</strong>
                <div className={'website-section-field'}>
                  <div>{translate('website-card-image')}</div>
                  <Space wrap>
                    {card.imageAssetId ? (
                      <Thumbnail id={card.imageAssetId} images={images} />
                    ) : (
                      <span>{translate('website-image-none')}</span>
                    )}
                    <Button onClick={() => setPicking(index)}>
                      {translate(card.imageAssetId ? 'website-image-change' : 'website-image-choose')}
                    </Button>
                    {card.imageAssetId ? (
                      <Button onClick={() => setCard(index, 'imageAssetId')}>
                        {translate('website-image-remove')}
                      </Button>
                    ) : null}
                  </Space>
                  {imageError ? (
                    <div role={'alert'} className={'ant-form-item-explain-error'}>
                      {imageError}
                    </div>
                  ) : null}
                </div>
                {cardText(index, 'title', translate('website-card-title'), 80)}
                {cardText(index, 'text', translate('website-card-text'), 300, true)}
                {cardText(index, 'link', translate('website-card-link'), 2000)}
                <Space>
                  <Button
                    aria-label={translate('website-move-up', { name })}
                    disabled={index === 0}
                    onClick={() => moveCard(index, -1)}
                  >
                    ↑
                  </Button>
                  <Button
                    aria-label={translate('website-move-down', { name })}
                    disabled={index === cards.length - 1}
                    onClick={() => moveCard(index, 1)}
                  >
                    ↓
                  </Button>
                  <Button
                    aria-label={translate('website-remove-named', { name })}
                    onClick={() => setCards(cards.filter((_, i) => i !== index))}
                  >
                    {translate('website-remove')}
                  </Button>
                </Space>
              </div>
            )
          })}
          <Button disabled={cards.length >= MAX_CARDS} onClick={() => setCards([...cards, {}])}>
            {translate('website-card-add')}
          </Button>
          <small>{translate('website-card-count', { count: cards.length, max: MAX_CARDS })}</small>
          <div aria-live={'polite'} style={{ position: 'absolute', left: -10000 }}>
            {announcement}
          </div>
          {errors.items ? (
            <div role={'alert'} className={'ant-form-item-explain-error'}>
              {errors.items}
            </div>
          ) : null}
          {picker}
        </Space>
      )
    }
    // Pricing plans (specs/005-website-blocks, slice 88c). Features are typed one per line.
    case 'pricing': {
      const plans = getPlans(section)
      const setPlans = (next: iPlan[]) => onChange({ ...section, plans: next })
      const setPlan = (index: number, changes: Partial<iPlan>) =>
        setPlans(
          plans.map((plan, i) => {
            if (i !== index) return plan
            const next: iPlan = { ...plan, ...changes }
            // An empty optional field is left out, as the API refuses an empty link; name and price stay.
            ;(['period', 'buttonText', 'buttonUrl'] as const).forEach((name) => {
              if (next[name] === '') delete next[name]
            })
            if (next.features?.length === 0) delete next.features
            if (next.highlight === false) delete next.highlight
            return next
          }),
        )
      const movePlan = (index: number, by: number) => {
        const next = [...plans]
        const [plan] = next.splice(index, 1)
        next.splice(index + by, 0, plan)
        setPlans(next)
        setAnnouncement(translate('website-plan-moved', { number: index + by + 1 }))
      }
      const planText = (
        index: number,
        name: 'name' | 'price' | 'period' | 'buttonText' | 'buttonUrl',
        label: string,
        max: number,
      ) => {
        const id = fieldId(`plans-${index}-${name}`)
        const error = errors[`plans[${index}].${name}`]
        return (
          <Field id={id} label={label} error={error}>
            <Input
              id={id}
              value={`${plans[index][name] ?? ''}`}
              maxLength={max}
              status={error ? 'error' : undefined}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${id}-error` : undefined}
              onChange={(e) => setPlan(index, { [name]: e.target.value })}
            />
          </Field>
        )
      }
      return (
        <Space orientation={'vertical'} style={{ width: '100%' }}>
          {field('heading', translate('website-section-heading'), text('heading', 120))}
          {field('intro', translate('website-section-intro'), text('intro', 500, true))}
          {plans.map((plan, index) => {
            const name = translate('website-plan-number', { number: index + 1 })
            const featuresId = fieldId(`plans-${index}-features`)
            const featuresError =
              errors[`plans[${index}].features`] ||
              Object.entries(errors).find(([path]) => path.startsWith(`plans[${index}].features[`))?.[1]
            return (
              // eslint-disable-next-line react/no-array-index-key
              <div key={index} role={'group'} aria-label={name} className={'website-card-editor'}>
                <strong>{name}</strong>
                {planText(index, 'name', translate('website-plan-name'), 40)}
                {planText(index, 'price', translate('website-plan-price'), 20)}
                {planText(index, 'period', translate('website-plan-period'), 20)}
                <Field id={featuresId} label={translate('website-plan-features')} error={featuresError}>
                  <Input.TextArea
                    id={featuresId}
                    value={(plan.features || []).join('\n')}
                    autoSize={{ minRows: 3 }}
                    status={featuresError ? 'error' : undefined}
                    aria-invalid={featuresError ? true : undefined}
                    aria-describedby={featuresError ? `${featuresId}-error` : undefined}
                    onChange={(e) =>
                      setPlan(index, { features: e.target.value === '' ? [] : e.target.value.split('\n') })
                    }
                    // Blank lines are dropped on leaving the box, so they never count against the 10.
                    onBlur={() => {
                      const lines = plan.features || []
                      const kept = lines.filter((line) => line.trim())
                      if (kept.length !== lines.length) setPlan(index, { features: kept })
                    }}
                  />
                </Field>
                {planText(index, 'buttonText', translate('website-section-button-text'), 40)}
                {planText(index, 'buttonUrl', translate('website-section-button-url'), 2000)}
                <Checkbox
                  checked={plan.highlight === true}
                  onChange={(e) => setPlan(index, { highlight: e.target.checked })}
                >
                  {translate('website-plan-highlight')}
                </Checkbox>
                <Space>
                  <Button
                    aria-label={translate('website-move-up', { name })}
                    disabled={index === 0}
                    onClick={() => movePlan(index, -1)}
                  >
                    ↑
                  </Button>
                  <Button
                    aria-label={translate('website-move-down', { name })}
                    disabled={index === plans.length - 1}
                    onClick={() => movePlan(index, 1)}
                  >
                    ↓
                  </Button>
                  <Button
                    aria-label={translate('website-remove-named', { name })}
                    onClick={() => setPlans(plans.filter((_, i) => i !== index))}
                  >
                    {translate('website-remove')}
                  </Button>
                </Space>
              </div>
            )
          })}
          <Button disabled={plans.length >= MAX_PLANS} onClick={() => setPlans([...plans, { name: '', price: '' }])}>
            {translate('website-plan-add')}
          </Button>
          <small>{translate('website-plan-count', { count: plans.length, max: MAX_PLANS })}</small>
          <div aria-live={'polite'} style={{ position: 'absolute', left: -10000 }}>
            {announcement}
          </div>
          {errors.plans ? (
            <div role={'alert'} className={'ant-form-item-explain-error'}>
              {errors.plans}
            </div>
          ) : null}
        </Space>
      )
    }
    // Message form (specs/006-website-message-form): the visitor's fields are fixed; the block sets its words.
    case 'form':
      return (
        <Space orientation={'vertical'} style={{ width: '100%' }}>
          <div>{translate('website-form-help')}</div>
          {field('heading', translate('website-section-heading'), text('heading', 120))}
          {field('intro', translate('website-section-intro'), text('intro', 500, true))}
          {field('buttonText', translate('website-form-button'), text('buttonText', 40))}
          {field('thanks', translate('website-form-thanks'), text('thanks', 300, true))}
          {/* specs/007-website-hubspot-map: also sent on to a HubSpot form; our email can be switched off. */}
          <div>{translate('website-form-hubspot-help')}</div>
          {field('hubspotPortalId', translate('website-form-hubspot-portal'), text('hubspotPortalId', 12))}
          {field('hubspotFormId', translate('website-form-hubspot-form'), text('hubspotFormId', 36))}
          {field('hubspotMessageField', translate('website-form-hubspot-field'), text('hubspotMessageField', 100))}
          <Checkbox checked={section.noEmail === true} onChange={(e) => set('noEmail', e.target.checked || undefined)}>
            {translate('website-form-no-email')}
          </Checkbox>
        </Space>
      )
    // A map on its own (spec 005, slice 88c).
    case 'map':
      return (
        <Space orientation={'vertical'} style={{ width: '100%' }}>
          {field('mapUrl', translate('website-section-map-url'), text('mapUrl', 2000))}
          {field('chinaMapUrl', translate('website-map-china-url'), text('chinaMapUrl', 2000))}
          {imageField('imageAssetId', translate('website-map-picture'), true)}
          {picker}
          {field('imageAlt', translate('website-map-picture-alt'), text('imageAlt', 200))}
          {flag('fullWidth', 'website-section-full-width')}
          <div>
            <div id={fieldId('height')}>{translate('website-map-height')}</div>
            <Radio.Group
              aria-labelledby={fieldId('height')}
              value={MAP_HEIGHTS.includes(`${section.height}`) ? section.height : 'medium'}
              onChange={(e) => set('height', e.target.value)}
            >
              {MAP_HEIGHTS.map((height) => (
                <Radio key={height} value={height}>
                  {translate(`website-map-height-${height}`)}
                </Radio>
              ))}
            </Radio.Group>
          </div>
        </Space>
      )
    // Buttons on their own (spec 010): the band's buttons as a block.
    case 'buttons':
      return (
        <Space orientation={'vertical'} style={{ width: '100%' }}>
          {buttonFields}
        </Space>
      )
    // A small card (spec 010): icon, title, a line of text, an optional link.
    case 'tile':
      return (
        <Space orientation={'vertical'} style={{ width: '100%' }}>
          {imageField('imageAssetId', translate('website-tile-icon'), true)}
          {picker}
          {field('imageAlt', translate('website-section-alt'), text('imageAlt', 200))}
          {field('title', translate('website-tile-title'), text('title', 80))}
          {field('text', translate('website-tile-text'), text('text', 200, true))}
          {field('link', translate('website-tile-link'), text('link', 2000))}
        </Space>
      )
    // A blank space (SMN-98): small (absent), medium, large or a custom height.
    case 'space': {
      const size = ['medium', 'large', 'custom'].includes(`${section.size}`) ? `${section.size}` : 'small'
      const [min, max] = SPACE_CUSTOM_RANGE
      const height = typeof section.height === 'number' ? section.height : undefined
      return (
        <Space orientation={'vertical'} style={{ width: '100%' }}>
          <div>
            <div id={fieldId('size')}>{translate('website-space-size')}</div>
            <Radio.Group
              name={fieldId('size')}
              aria-labelledby={fieldId('size')}
              value={size}
              // The default is left out, as the other blocks leave out theirs.
              onChange={(e) => set('size', e.target.value === 'small' ? undefined : e.target.value)}
            >
              {['small', 'medium', 'large', 'custom'].map((value) => (
                <Radio key={value} value={value}>
                  {translate(`website-opt-${value}`)}
                </Radio>
              ))}
            </Radio.Group>
          </div>
          {size === 'custom'
            ? field(
                'height',
                translate('website-space-height', { min, max }),
                <InputNumber
                  id={fieldId('height')}
                  min={min}
                  max={max}
                  precision={0}
                  value={height}
                  onChange={(value) => set('height', value ?? undefined)}
                  onBlur={() => height !== undefined && set('height', Math.min(max, Math.max(min, Math.round(height))))}
                />,
              )
            : null}
        </Space>
      )
    }
    // A title and a line under it (SMN-101): small, medium (absent), large or a custom font size.
    case 'heading': {
      const size = ['small', 'large', 'custom'].includes(`${section.size}`) ? `${section.size}` : 'medium'
      const [min, max] = HEADING_CUSTOM_RANGE
      const fontSize = typeof section.fontSize === 'number' ? section.fontSize : undefined
      return (
        <Space orientation={'vertical'} style={{ width: '100%' }}>
          {field('title', translate('website-heading-title'), text('title', 120))}
          {field('text', translate('website-heading-text'), text('text', 300, true))}
          <div>
            <div id={fieldId('size')}>{translate('website-heading-size')}</div>
            <Radio.Group
              name={fieldId('size')}
              aria-labelledby={fieldId('size')}
              value={size}
              // The default is left out, as the other blocks leave out theirs.
              onChange={(e) => set('size', e.target.value === 'medium' ? undefined : e.target.value)}
            >
              {['small', 'medium', 'large', 'custom'].map((value) => (
                <Radio key={value} value={value}>
                  {translate(`website-opt-${value}`)}
                </Radio>
              ))}
            </Radio.Group>
          </div>
          {size === 'custom'
            ? field(
                'fontSize',
                translate('website-heading-font-size', { min, max }),
                <InputNumber
                  id={fieldId('fontSize')}
                  min={min}
                  max={max}
                  precision={0}
                  value={fontSize}
                  onChange={(value) => set('fontSize', value ?? undefined)}
                  onBlur={() =>
                    fontSize !== undefined && set('fontSize', Math.min(max, Math.max(min, Math.round(fontSize))))
                  }
                />,
              )
            : null}
        </Space>
      )
    }
    // A row (spec 010): its options, and its blocks listed as the page lists its own.
    case 'row': {
      const blocks = getBlocks(section)
      const setBlocks = (next: IWebsiteSection[]) => onChange({ ...section, blocks: next })
      const choice = (name: keyof typeof ROW_OPTIONS, label: string) => {
        const { values, fallback } = ROW_OPTIONS[name]
        return (
          <div key={name}>
            <div id={fieldId(name)}>{label}</div>
            <Radio.Group
              name={fieldId(name)}
              aria-labelledby={fieldId(name)}
              value={values.includes(`${section[name]}` as never) ? section[name] : fallback}
              // The default is left out, as the other blocks leave out theirs.
              onChange={(e) => set(name, e.target.value === fallback ? undefined : e.target.value)}
            >
              {values.map((value) => (
                <Radio key={value} value={value}>
                  {translate(`website-opt-${value}`)}
                </Radio>
              ))}
            </Radio.Group>
          </div>
        )
      }
      const move = (index: number, by: number) => {
        const next = [...blocks]
        const [block] = next.splice(index, 1)
        next.splice(index + by, 0, block)
        setBlocks(next)
      }
      const add = (type: string) => {
        const block = newSection(type)
        setBlocks([...blocks, block])
        onSelect?.(block.id)
      }
      const isFull = canAdd === false || blocks.length >= MAX_ROW_BLOCKS
      const hasBackground = typeof section.background === 'string'
      return (
        <Space orientation={'vertical'} style={{ width: '100%' }}>
          {/* The Reader ignores width and padding on a row inside a row. */}
          {parents === 0 ? choice('width', translate('website-row-content-width')) : null}
          <div className={'website-section-field'}>
            <label htmlFor={fieldId('background')}>{translate('website-row-background')}</label>
            <div>
              <input
                id={fieldId('background')}
                type={'color'}
                value={hasBackground ? `${section.background}` : '#ffffff'}
                onChange={(e) => set('background', e.target.value)}
              />
              {hasBackground ? (
                <Button type={'link'} size={'small'} onClick={() => set('background', undefined)}>
                  {translate('website-row-background-none')}
                </Button>
              ) : null}
            </div>
            {errors.background ? (
              <div role={'alert'} className={'ant-form-item-explain-error'}>
                {errors.background}
              </div>
            ) : null}
          </div>
          {parents === 0 ? choice('padding', translate('website-row-padding')) : null}
          {choice('direction', translate('website-row-direction'))}
          <Checkbox
            checked={section.wrap !== false}
            onChange={(e) => set('wrap', e.target.checked ? undefined : false)}
          >
            {translate('website-row-wrap')}
          </Checkbox>
          {choice('justify', translate('website-row-justify'))}
          {choice('align', translate('website-row-align'))}
          {choice('gap', translate('website-row-gap'))}
          <div role={'group'} aria-label={translate('website-row-blocks')}>
            <strong>{translate('website-row-blocks')}</strong>
            {blocks.length === 0 ? <div>{translate('website-row-empty')}</div> : null}
            {blocks.map((block, index) => {
              const name = `${index + 1}. ${translate(`website-section-type-${block.type}`)}`
              return (
                <Space key={block.id} wrap>
                  <span>{name}</span>
                  <Button aria-label={translate('website-canvas-edit', { name })} onClick={() => onSelect?.(block.id)}>
                    {translate('website-edit')}
                  </Button>
                  <Button
                    aria-label={translate('website-move-up', { name })}
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  >
                    ↑
                  </Button>
                  <Button
                    aria-label={translate('website-move-down', { name })}
                    disabled={index === blocks.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    ↓
                  </Button>
                  <PopConfirm
                    title={translate('website-section-remove-confirm')}
                    okText={translate('website-remove')}
                    cancelText={translate('cancel')}
                    okButtonProps={{ danger: true }}
                    onConfirm={() => setBlocks(blocks.filter((_, i) => i !== index))}
                  >
                    <Button aria-label={translate('website-remove-named', { name })}>
                      {translate('website-remove')}
                    </Button>
                  </PopConfirm>
                </Space>
              )
            })}
          </div>
          {errors.blocks ? (
            <div role={'alert'} className={'ant-form-item-explain-error'}>
              {errors.blocks}
            </div>
          ) : null}
          {/* A row inside a row is allowed; a third level is not offered. */}
          <BlockPalette
            isFull={isFull}
            onAdd={add}
            types={ADDABLE_SECTION_TYPES.filter((type) => type !== 'row' || parents === 0)}
            // Its tiles add into this row; dragged to the canvas they would go elsewhere (SMN-103).
            canDrag={false}
          />
          <small>
            {translate(isFull ? 'website-row-add-full' : 'website-row-count', {
              count: blocks.length,
              max: MAX_ROW_BLOCKS,
            })}
          </small>
        </Space>
      )
    }
    case 'text':
      return field(
        'html',
        translate('website-section-text'),
        <RichTextEditor
          value={`${section.html ?? ''}`}
          toolbar={TEXT_TOOLBAR}
          plugins={TEXT_PLUGINS}
          ariaLabel={translate('website-section-text')}
          onLiveChange={(html) => onChange({ ...section, html })}
        />,
      )
    case 'contact':
      return (
        <Space orientation={'vertical'} style={{ width: '100%' }}>
          <div>{translate('website-section-contact-help')}</div>
          {(['showPhone', 'showEmail', 'showAddress'] as const).map((name) => (
            <Checkbox
              key={name}
              checked={section[name] === true}
              onChange={(e) => onChange({ ...section, [name]: e.target.checked })}
            >
              {translate(`website-section-${name}`)}
            </Checkbox>
          ))}
          {field('mapUrl', translate('website-section-map-url'), text('mapUrl', 2000))}
        </Space>
      )
    case 'articles':
      return (
        <Space orientation={'vertical'} style={{ width: '100%' }}>
          {field(
            'companyId',
            translate('website-articles-source'),
            <SourceCompany
              id={fieldId('companyId')}
              value={section.companyId as string | undefined}
              onChange={(companyId) => set('companyId', companyId)}
            />,
          )}
          {field(
            'count',
            translate('website-section-article-count'),
            <InputNumber
              id={fieldId('count')}
              min={ARTICLES_COUNT.min}
              max={ARTICLES_COUNT.max}
              precision={0}
              value={Number(section.count) || 3}
              onChange={(count) => onChange({ ...section, count: count ?? 3 })}
            />,
          )}
          {field(
            'tagNames',
            translate('website-section-tags'),
            <Select
              id={fieldId('tagNames')}
              mode={'tags'}
              maxCount={MAX_ARTICLE_TAGS}
              open={false}
              suffixIcon={null}
              tokenSeparators={[',', '，']}
              style={{ width: '100%' }}
              value={
                Array.isArray(section.tagNames)
                  ? (section.tagNames as string[])
                  : section.tagName
                    ? [`${section.tagName}`]
                    : []
              }
              onChange={(tags: string[]) => {
                // The old single tag goes into the list (SMN-112).
                const rest = { ...section }
                delete rest.tagName
                delete rest.tagNames
                const tagNames = tags.map((tag) => tag.trim().slice(0, 50)).filter((tag) => tag !== '')
                onChange(tagNames.length > 0 ? { ...rest, tagNames } : rest)
              }}
            />,
          )}
          {field(
            'from',
            translate('website-articles-from'),
            <Input
              type={'date'}
              id={fieldId('from')}
              value={`${section.from ?? ''}`}
              onChange={(e) => set('from', e.target.value)}
            />,
          )}
          {field(
            'to',
            translate('website-articles-to'),
            <Input
              type={'date'}
              id={fieldId('to')}
              value={`${section.to ?? ''}`}
              onChange={(e) => set('to', e.target.value)}
            />,
          )}
          <div>
            <div id={fieldId('sort')}>{translate('website-articles-sort')}</div>
            <Radio.Group
              aria-labelledby={fieldId('sort')}
              // Its own name: without one, antd names radio groups by a shared id in tests, where the layout's would
              // then unselect.
              name={fieldId('sort')}
              value={section.sort === 'oldest' ? 'oldest' : 'newest'}
              // Newest first is the default, left out.
              onChange={(e) => set('sort', e.target.value === 'newest' ? undefined : e.target.value)}
            >
              <Radio value={'newest'}>{translate('website-articles-sort-newest')}</Radio>
              <Radio value={'oldest'}>{translate('website-articles-sort-oldest')}</Radio>
            </Radio.Group>
          </div>
          <div>
            <div id={fieldId('layout')}>{translate('website-articles-layout')}</div>
            <Radio.Group
              aria-labelledby={fieldId('layout')}
              value={['featured', 'list'].includes(`${section.layout}`) ? section.layout : 'grid'}
              // Grid is the default, left out; list (SMN-104) as the original blog page.
              onChange={(e) => set('layout', e.target.value === 'grid' ? undefined : e.target.value)}
            >
              <Radio value={'grid'}>{translate('website-articles-layout-grid')}</Radio>
              <Radio value={'featured'}>{translate('website-articles-layout-featured')}</Radio>
              <Radio value={'list'}>{translate('website-articles-layout-list')}</Radio>
            </Radio.Group>
          </div>
        </Space>
      )
    case 'image':
      return (
        <Space orientation={'vertical'} style={{ width: '100%' }}>
          {imageField('assetId', translate('website-section-image'), false)}
          {field('alt', translate('website-section-alt'), text('alt', 200))}
          {field('caption', translate('website-section-caption'), text('caption', 300))}
          {picker}
        </Space>
      )
    case 'gallery': {
      const gallery = (section.images as iGalleryImage[]) || []
      const setGallery = (next: iGalleryImage[]) => onChange({ ...section, images: next })
      const move = (index: number, by: number) => {
        const next = [...gallery]
        const [image] = next.splice(index, 1)
        next.splice(index + by, 0, image)
        setGallery(next)
        setAnnouncement(translate('website-gallery-moved', { number: index + by + 1 }))
      }
      // Rows keep their identity when moved: the image id, and which copy of it when it is used twice.
      const keys = gallery.map((image, index) => {
        const copy = gallery.slice(0, index).filter((g) => g.assetId === image.assetId).length
        return `${image.assetId}-${copy}`
      })
      return (
        <Space orientation={'vertical'} style={{ width: '100%' }}>
          {gallery.map((image, index) => {
            const name = translate('website-gallery-image', { number: index + 1 })
            const altId = `${section.id}-images-${index}-alt`
            const altError = errors[`images[${index}].alt`] || errors[`images[${index}].assetId`]
            return (
              <Space key={keys[index]} wrap align={'start'}>
                <Thumbnail id={image.assetId} images={images} />
                <div>
                  <label htmlFor={altId}>{translate('website-gallery-alt', { number: index + 1 })}</label>
                  <Input
                    id={altId}
                    value={image.alt ?? ''}
                    maxLength={200}
                    status={altError ? 'error' : undefined}
                    onChange={(e) =>
                      setGallery(
                        gallery.map((g, i) => {
                          if (i !== index) return g
                          // An empty description is left out, as other empty fields are.
                          return e.target.value === '' ? { assetId: g.assetId } : { ...g, alt: e.target.value }
                        }),
                      )
                    }
                  />
                  {altError ? (
                    <div role={'alert'} className={'ant-form-item-explain-error'}>
                      {altError}
                    </div>
                  ) : null}
                </div>
                <Button
                  aria-label={translate('website-move-up', { name })}
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                >
                  ↑
                </Button>
                <Button
                  aria-label={translate('website-move-down', { name })}
                  disabled={index === gallery.length - 1}
                  onClick={() => move(index, 1)}
                >
                  ↓
                </Button>
                <Button
                  aria-label={translate('website-remove-named', { name })}
                  onClick={() => setGallery(gallery.filter((_, i) => i !== index))}
                >
                  {translate('website-remove')}
                </Button>
              </Space>
            )
          })}
          <Button disabled={gallery.length >= MAX_GALLERY_IMAGES} onClick={() => setPicking('images')}>
            {translate('website-gallery-add')}
          </Button>
          <div aria-live={'polite'} style={{ position: 'absolute', left: -10000 }}>
            {announcement}
          </div>
          {errors.images ? (
            <div role={'alert'} className={'ant-form-item-explain-error'}>
              {errors.images}
            </div>
          ) : null}
          {picker}
        </Space>
      )
    }
    default:
      return <div>{translate('website-section-unknown')}</div>
  }
}

// SMN-102: "show the whole picture" on a banner. The picture's size is read when the box is ticked and again whenever
// the picture changes, so the site can keep the banner in its proportions; unticked, the size is dropped.
const FitImage = ({
  section,
  onChange,
  url,
}: {
  section: IWebsiteSection
  onChange: (section: IWebsiteSection) => void
  url?: string
}) => {
  // The latest block, for a size that arrives after other edits.
  const latest = useRef(section)
  latest.current = section
  // The picture the saved size was read from; another one, or none that loads, drops it (review: a banner kept the
  // old picture's proportions until the new one loaded, or for good when it did not).
  const measured = useRef(url)
  useEffect(() => {
    if (section.fitImage !== true || !url) return
    let isCurrent = true
    const drop = () => {
      const now = latest.current
      if (now.imageWidth === undefined && now.imageHeight === undefined) return
      const next = { ...now }
      delete next.imageWidth
      delete next.imageHeight
      latest.current = next
      onChange(next)
    }
    if (measured.current !== url) drop()
    const picture = new Image()
    picture.onload = () => {
      const { naturalWidth: imageWidth, naturalHeight: imageHeight } = picture
      const now = latest.current
      if (!isCurrent || !imageWidth || !imageHeight) return
      measured.current = url
      if (now.imageWidth !== imageWidth || now.imageHeight !== imageHeight)
        onChange({ ...now, imageWidth, imageHeight })
    }
    picture.onerror = () => isCurrent && drop()
    picture.src = url
    return () => {
      isCurrent = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section.fitImage, url])
  return (
    <Checkbox
      checked={section.fitImage === true}
      disabled={!url && section.fitImage !== true}
      onChange={(e) => {
        const next: IWebsiteSection = { ...section, fitImage: true }
        if (!e.target.checked) {
          delete next.fitImage
          delete next.imageWidth
          delete next.imageHeight
        }
        onChange(next)
      }}
    >
      {translate('website-section-fit-image')}
    </Checkbox>
  )
}

// Every block's editor, then the choices shared by all blocks: a pair in one row (spec 009, on the page only), the
// width of a block inside a row (spec 010) and the pages a shared block shows on (SMN-95).
const SectionEditor = (props: iSectionEditor) => {
  const { section, parents = 0, pages, errors = {} } = props
  // The API refuses side by side on a row, and on any block inside one: not kept.
  const onChange = (next: IWebsiteSection) => {
    const rest = { ...next }
    if (section.type === 'row' || parents > 0) delete rest.sideBySide
    props.onChange(rest)
  }
  const hidden = Array.isArray(section.hiddenPageIds) ? (section.hiddenPageIds as string[]) : []
  return (
    <Space orientation={'vertical'} style={{ width: '100%' }}>
      <TypeEditor {...props} onChange={onChange} />
      <StyleFields section={section} onChange={onChange} errors={errors} />
      {/* SMN-102: the rest closed until opened, as the Style part; open by itself with a problem. */}
      {(parents === 0 && section.type !== 'row') || parents > 0 || (pages && parents === 0) ? (
        <details
          className={'website-section-field website-section-part'}
          open={errors.basis || errors.hiddenPageIds ? true : undefined}
        >
          <summary>
            <strong>{translate('website-section-more')}</strong>
          </summary>
          <Space orientation={'vertical'} style={{ width: '100%' }}>
            {parents === 0 && section.type !== 'row' ? (
              <Checkbox
                checked={section.sideBySide === true}
                onChange={(e) => {
                  const next = { ...section, sideBySide: e.target.checked || undefined }
                  if (!e.target.checked) delete next.sideBySide
                  onChange(next)
                }}
              >
                {translate('website-section-side-by-side')}
              </Checkbox>
            ) : parents > 0 ? (
              <div>
                <div id={`${section.id}-basis`}>{translate('website-block-basis')}</div>
                <Radio.Group
                  name={`${section.id}-basis`}
                  aria-labelledby={`${section.id}-basis`}
                  value={BASES.includes(`${section.basis}`) ? section.basis : 'auto'}
                  onChange={(e) => {
                    const next = { ...section, basis: e.target.value }
                    if (e.target.value === 'auto') delete next.basis
                    onChange(next)
                  }}
                >
                  {BASES.map((basis) => (
                    <Radio key={basis} value={basis}>
                      {basis === 'auto' || basis === 'full' ? translate(`website-opt-${basis}`) : basis}
                    </Radio>
                  ))}
                </Radio.Group>
                {errors.basis ? (
                  <div role={'alert'} className={'ant-form-item-explain-error'}>
                    {errors.basis}
                  </div>
                ) : null}
              </div>
            ) : null}
            {pages && parents === 0 ? (
              <div role={'group'} aria-label={translate('website-shared-show-on')}>
                <div>{translate('website-shared-show-on')}</div>
                <Space orientation={'vertical'}>
                  {pages.map((page) => (
                    <Checkbox
                      key={page.id}
                      checked={!hidden.includes(page.id)}
                      onChange={(e) => {
                        const next = { ...section }
                        const ids = e.target.checked ? hidden.filter((id) => id !== page.id) : [...hidden, page.id]
                        if (ids.length > 0) next.hiddenPageIds = ids
                        else delete next.hiddenPageIds
                        onChange(next)
                      }}
                    >
                      {page.title}
                    </Checkbox>
                  ))}
                </Space>
                {errors.hiddenPageIds ? (
                  <div role={'alert'} className={'ant-form-item-explain-error'}>
                    {errors.hiddenPageIds}
                  </div>
                ) : null}
              </div>
            ) : null}
          </Space>
        </details>
      ) : null}
    </Space>
  )
}

// The checks the browser can make before saving; the API checks everything again.
export function checkSection(section: IWebsiteSection): { [field: string]: string } {
  const errors: { [field: string]: string } = {}
  if (section.type === 'hero' || section.type === 'split' || section.type === 'buttons') {
    ;(['buttonUrl', 'button2Url'] as const).forEach((name) => {
      if (typeof section[name] === 'string' && !isLink(section[name] as string)) {
        errors[name] = translate('website-section-bad-link')
      }
    })
    // The second button needs both, as the API says (spec 005); the first keeps accepting one alone.
    const hasText = typeof section.button2Text === 'string'
    if (hasText !== (typeof section.button2Url === 'string')) {
      errors[hasText ? 'button2Url' : 'button2Text'] = translate('website-section-button2-both')
    }
  }
  // Whole numbers in range, so a value typed and saved without leaving the box does not reach the API's 400.
  const isWhole = (value: unknown, [min, max]: readonly [number, number]) =>
    typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
  if (section.type === 'space') {
    if (section.size === 'custom' && typeof section.height !== 'number') {
      errors.height = translate('website-space-height-required')
    } else if (typeof section.height === 'number' && !isWhole(section.height, SPACE_CUSTOM_RANGE)) {
      errors.height = translate('website-space-height-range', {
        min: SPACE_CUSTOM_RANGE[0],
        max: SPACE_CUSTOM_RANGE[1],
      })
    }
  }
  if (section.type === 'heading') {
    if (!`${section.title ?? ''}`.trim()) errors.title = translate('website-section-required')
    if (section.size === 'custom' && typeof section.fontSize !== 'number') {
      errors.fontSize = translate('website-heading-font-size-required')
    } else if (typeof section.fontSize === 'number' && !isWhole(section.fontSize, HEADING_CUSTOM_RANGE)) {
      errors.fontSize = translate('website-heading-font-size-range', {
        min: HEADING_CUSTOM_RANGE[0],
        max: HEADING_CUSTOM_RANGE[1],
      })
    }
  }
  const style = section.style as { [key: string]: unknown } | undefined
  if (style && typeof style === 'object') {
    const checkRanges = (
      values: { [key: string]: unknown },
      ranges: { [key: string]: readonly [number, number] },
      prefix: string,
    ) =>
      Object.entries(ranges).forEach(([key, [min, max]]) => {
        if (values[key] !== undefined && !isWhole(values[key], [min, max])) {
          errors[`${prefix}.${key}`] = translate('website-style-range', { min, max })
        }
      })
    checkRanges(style, BLOCK_STYLE_RANGES, 'style')
    // SMN-102: tablet and mobile values; a title size only on a Header.
    STYLE_DEVICES.forEach((device) => {
      const values = style[device]
      if (values && typeof values === 'object' && !Array.isArray(values)) {
        const { fontSize, ...ranges } = DEVICE_STYLE_RANGES
        checkRanges(
          values as { [key: string]: unknown },
          section.type === 'heading' ? { ...ranges, fontSize } : ranges,
          `style.${device}`,
        )
      }
    })
    // SMN-99: class names as the API takes them.
    const { className } = style
    if (
      className !== undefined &&
      !(typeof className === 'string' && className.length <= CLASS_NAME_MAX && CLASS_NAMES.test(className))
    ) {
      errors['style.className'] = translate('website-style-class-bad')
    }
    // SMN-113: an anchor as the API takes it. One per page is checked by the API, which sees the shared blocks too.
    const { anchor } = style
    if (anchor !== undefined && !(typeof anchor === 'string' && ANCHOR.test(anchor))) {
      errors['style.anchor'] = translate('website-style-anchor-bad')
    }
  }
  if (section.type === 'tile' && typeof section.link === 'string' && !isLink(section.link)) {
    errors.link = translate('website-section-bad-link')
  }
  if (section.type === 'row') {
    const blocks = getBlocks(section)
    if (blocks.length === 0) errors.blocks = translate('website-row-required')
    blocks.forEach((block, index) =>
      Object.entries(checkSection(block)).forEach(([field, problem]) => {
        errors[`blocks[${index}].${field}`] = problem
      }),
    )
  }
  if (section.type === 'cards') {
    const cards = getCards(section)
    if (cards.length === 0) errors.items = translate('website-section-cards-required')
    cards.forEach((card, index) => {
      if (typeof card?.link === 'string' && !isLink(card.link)) {
        errors[`items[${index}].link`] = translate('website-section-bad-link')
      }
    })
  }
  if (section.type === 'pricing') {
    const plans = getPlans(section)
    if (plans.length === 0) errors.plans = translate('website-section-plans-required')
    plans.forEach((plan, index) => {
      if (!`${plan?.name ?? ''}`.trim()) errors[`plans[${index}].name`] = translate('website-section-required')
      if (!`${plan?.price ?? ''}`.trim()) errors[`plans[${index}].price`] = translate('website-section-required')
      const lines = (plan?.features || []).filter((line) => `${line}`.trim())
      if (lines.length > MAX_FEATURES) {
        errors[`plans[${index}].features`] = translate('website-plan-features-max', { max: MAX_FEATURES })
      } else if (lines.some((line) => `${line}`.length > MAX_FEATURE_LENGTH)) {
        errors[`plans[${index}].features`] = translate('website-plan-feature-long', { max: MAX_FEATURE_LENGTH })
      }
      if (typeof plan?.buttonUrl === 'string' && !isLink(plan.buttonUrl)) {
        errors[`plans[${index}].buttonUrl`] = translate('website-section-bad-link')
      }
    })
  }
  if (section.type === 'map' && getProtocol(`${section.mapUrl ?? ''}`) !== 'https:') {
    errors.mapUrl = translate('website-section-bad-map-url')
  }
  if (
    section.type === 'map' &&
    typeof section.chinaMapUrl === 'string' &&
    getProtocol(section.chinaMapUrl) !== 'https:'
  ) {
    errors.chinaMapUrl = translate('website-section-bad-map-url')
  }
  if (section.type === 'form') {
    // The same rules as the API's (spec 007): the two ids both or neither.
    HUBSPOT_PATTERNS.forEach(([name, pattern]) => {
      const value = section[name]
      if (typeof value === 'string' && !pattern.test(value)) errors[name] = translate(`website-form-bad-${name}`)
    })
    const hasPortal = typeof section.hubspotPortalId === 'string'
    if (hasPortal !== (typeof section.hubspotFormId === 'string')) {
      errors[hasPortal ? 'hubspotFormId' : 'hubspotPortalId'] = translate('website-section-required')
    }
  }
  if (section.type === 'split' && typeof section.imageAssetId !== 'string') {
    errors.imageAssetId = translate('website-section-image-required')
  }
  if (section.type === 'image' && typeof section.assetId !== 'string') {
    errors.assetId = translate('website-section-image-required')
  }
  if (section.type === 'gallery' && (!Array.isArray(section.images) || section.images.length === 0)) {
    errors.images = translate('website-section-gallery-required')
  }
  if (section.type === 'contact' && typeof section.mapUrl === 'string' && getProtocol(section.mapUrl) !== 'https:') {
    errors.mapUrl = translate('website-section-bad-map-url')
  }
  return errors
}

export default SectionEditor
