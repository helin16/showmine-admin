import React, { useMemo } from 'react'
import DOMPurify from 'dompurify'
import IAsset from '../../../Types/Asset/IAsset'
import ICompany from '../../../Types/Company/ICompany'
import {
  BASES,
  CLASS_NAME_MAX,
  CLASS_NAMES,
  CUSTOM_CSS_MAX,
  IWebsiteFooterItem,
  IWebsiteLayout,
  IWebsiteSection,
  IWebsiteTheme,
  ROW_OPTIONS,
} from '../../../Types/Website/IWebsite'
import { isLink } from '../SectionEditors'
import translate from '../../../i18n/translate'
import { getBlockClass, getBlockCss, getBlockRules } from './blockCss'
import { endDrag, startDrag } from './canvasDrag'

// The blocks as the Reader draws them (specs/004-website-visual-editor, research R2): markup and class names copied
// from showmine-reader src/components/Website (sections/index.tsx, Nav.tsx, Site.tsx), styled by its /website.css.
// ponytail: two copies of the markup; tests in both repositories pin the class names. A shared package if they drift.

export type iImages = { [assetId: string]: IAsset | null }
type iBlock = {
  section: IWebsiteSection
  images: iImages
  company?: ICompany
  // The page editor's selection, for the blocks inside a row (they are picked on the canvas like page blocks).
  selectedId?: string
  onSelect?: (id: string) => void
  problemIds?: string[]
  // SMN-103: blocks inside a row can be dragged to reorder them, and a row takes dropped blocks.
  canDrag?: boolean
}

// The hosts the API keeps frames from (showmine-api HtmlSanitizer).
const FRAME_HOSTS = ['player.bilibili.com', 'v.qq.com', 'www.youtube.com']
// The canvas's own instance, so its hook touches no other use of DOMPurify.
const purify = DOMPurify(window)
purify.addHook('uponSanitizeElement', (node, data) => {
  if (data.tagName !== 'iframe') return
  let host = ''
  try {
    const url = new URL((node as Element).getAttribute('src') || '')
    host = url.protocol === 'https:' ? url.hostname : ''
  } catch {
    // Not a full address: dropped.
  }
  if (!FRAME_HOSTS.includes(host)) node.parentNode?.removeChild(node)
})

// Unsaved text, not yet cleaned by the API, shown inside the signed-in admin (research R2a): cleaned here first.
// As the API's allow-list, tighter where it is safe; the canvas also stops link clicks.
export const cleanHtml = (html: string) =>
  purify.sanitize(html, {
    USE_PROFILES: { html: true },
    ADD_TAGS: ['iframe'],
    ADD_ATTR: ['allowfullscreen', 'frameborder'],
    // No ids or names: they would become globals of the admin page (DOM clobbering).
    FORBID_ATTR: ['id', 'name'],
    FORBID_TAGS: ['form', 'input', 'button', 'textarea', 'select', 'style'],
    // Web, email and phone links, and relative ones; no other scheme, and no //host.
    ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto|tel):|(?![a-z][a-z0-9+.-]*:|\/\/))/i,
  })

const urlOf = (images: iImages, assetId: unknown) =>
  typeof assetId === 'string' ? images[assetId]?.url || undefined : undefined

// background is sent as backgroundColor, so a picture set by the block's own CSS or style stays.
// The style every block may carry (SMN-97; reader sections/index.tsx getBlockStyle): each value is checked again and a bad
// one is left out. A text colour is a class plus a variable; the rest is inline. A row keeps its own background.
const intIn = (value: unknown, min: number, max: number) =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max ? value : undefined
export const getBlockStyle = (section: IWebsiteSection) => {
  const given = section.style
  const style: { [name: string]: string } = {}
  let className = ''
  if (!given || typeof given !== 'object' || Array.isArray(given)) return { className, style }
  const s = given as { [key: string]: unknown }
  if (section.type !== 'row' && /^#[0-9a-fA-F]{6}$/.test(`${s.background}`)) style.backgroundColor = `${s.background}`
  if (/^#[0-9a-fA-F]{6}$/.test(`${s.textColor}`)) {
    className = 'site-has-color'
    style['--block-text'] = `${s.textColor}`
  }
  if (['left', 'center', 'right'].includes(`${s.align}`)) style.textAlign = `${s.align}`
  const px: [string, number | undefined][] = [
    ['padding', intIn(s.padding, 0, 64)],
    ['borderRadius', intIn(s.cornerRadius, 0, 24)],
    ['marginTop', intIn(s.spaceAbove, 0, 96)],
    ['marginBottom', intIn(s.spaceBelow, 0, 96)],
  ]
  px.forEach(([name, value]) => {
    if (value !== undefined) style[name] = `${value}px`
  })
  const maxWidth = intIn(s.maxWidth, 320, 1200)
  if (maxWidth !== undefined) {
    style.maxWidth = `${maxWidth}px`
    style.marginInline = 'auto'
    style.boxSizing = 'border-box'
  }
  // Its per-device rules (SMN-102) name it by a class from its id, as the Reader.
  if (getBlockRules(section))
    className = className ? `${className} ${getBlockClass(section)}` : `${getBlockClass(section)}`
  // The site's own class names (SMN-99), for its custom CSS.
  if (typeof s.className === 'string' && s.className.length <= CLASS_NAME_MAX && CLASS_NAMES.test(s.className)) {
    className = className ? `${className} ${s.className}` : s.className
  }
  return { className, style }
}

// Braces outside comments and strings close as they open, so the CSS cannot end the canvas nesting early (review: a
// stray `}` would let every admin of the company load rules aimed at the admin itself). Escapes are taken as text.
export const isBalanced = (css: string) => {
  let depth = 0
  for (const char of css.replace(
    /\/\*[\s\S]*?(\*\/|$)|"(\\[\s\S]|[^"\\])*("|$)|'(\\[\s\S]|[^'\\])*('|$)|\\[\s\S]/g,
    '',
  )) {
    if (char === '{') depth += 1
    if (char === '}' && --depth < 0) return false
  }
  return depth === 0
}

// The blocks' per-device rules (SMN-102) for the canvas: as on the site, except that a block hidden on a device stays
// faintly visible, so it can still be picked and shown again.
export const getCanvasBlockCss = (sections: IWebsiteSection[]) =>
  getBlockCss(sections).replace(
    /display: none !important/g,
    'opacity: 0.35 !important; outline: 1px dashed #8c8c8c !important',
  )

// The site's CSS (SMN-99) for the canvas: nested in .site-canvas, so a rule such as `p { … }` styles the canvas, not
// the admin around it. Left out as the Reader leaves it out, and when its braces do not balance.
export const getCanvasCss = (customCss: unknown) =>
  typeof customCss === 'string' &&
  customCss.length <= CUSTOM_CSS_MAX &&
  !customCss.includes('<') &&
  customCss.trim() &&
  isBalanced(customCss)
    ? `.site-canvas {\n${customCss}\n}`
    : undefined
// The outermost element's class and style: the block's own, then its style's (which may replace a margin).
const bp = (section: IWebsiteSection, base: string, own?: React.CSSProperties) => {
  const { className, style } = getBlockStyle(section)
  const merged = { ...own, ...style } as React.CSSProperties
  return {
    className: className ? `${base} ${className}` : base,
    style: Object.keys(merged).length ? merged : undefined,
  }
}

// A band's buttons (reader sections/index.tsx Buttons, spec 005): a button shows with both its text and link.
const Buttons = ({ section }: iBlock) => {
  const hasFirst = !!(section.buttonUrl && section.buttonText)
  const hasSecond = !!(section.button2Url && section.button2Text)
  if (!hasFirst && !hasSecond && !section.note) return null
  return (
    <div className={'site-buttons'}>
      {/* Canvas links go nowhere. */}
      {hasFirst ? (
        <a className={'site-button'} href={'#'}>
          {`${section.buttonText}`}
        </a>
      ) : null}
      {hasSecond ? (
        <a className={'site-button second'} href={'#'}>
          {`${section.button2Text}`}
        </a>
      ) : null}
      {section.note ? <p className={'site-note'}>{`${section.note}`}</p> : null}
    </div>
  )
}

// SMN-102: "show the whole picture", as the Reader's getHeroRatio.
export const getHeroRatio = (section: IWebsiteSection, imageUrl?: string) => {
  const width = intIn(section.imageWidth, 1, 20000)
  const height = intIn(section.imageHeight, 1, 20000)
  return section.fitImage === true && imageUrl && width && height ? `${width} / ${height}` : undefined
}
const Hero = ({ section, images }: iBlock) => {
  const imageUrl = urlOf(images, section.imageAssetId)
  const ratio = getHeroRatio(section, imageUrl)
  return (
    <section
      {...bp(
        section,
        `site-hero${imageUrl ? ' with-image' : ''}${section.fullWidth === true ? ' site-full' : ''}${section.darkText === true ? ' dark-text' : ''}${ratio ? ' site-hero-fit' : ''}`,
        imageUrl
          ? { backgroundImage: `url("${encodeURI(imageUrl)}")`, ...(ratio ? { aspectRatio: ratio } : {}) }
          : undefined,
      )}
    >
      {section.heading ? <h1>{`${section.heading}`}</h1> : null}
      {section.subheading ? <p>{`${section.subheading}`}</p> : null}
      <Buttons section={section} images={images} />
    </section>
  )
}

// Image beside text (reader sections/index.tsx Split, spec 005).
const Split = ({ section, images }: iBlock) => {
  const imageUrl = urlOf(images, section.imageAssetId)
  return (
    <section
      {...bp(
        section,
        `site-split image-${section.imageSide === 'right' ? 'right' : 'left'}${section.imageBelow === true ? ' image-below' : ''}`,
      )}
    >
      {imageUrl ? <img src={imageUrl} alt={`${section.imageAlt || ''}`} /> : null}
      <div className={'site-split-text'}>
        {section.heading ? <h2>{`${section.heading}`}</h2> : null}
        {section.text ? <p>{`${section.text}`}</p> : null}
        <Buttons section={section} images={images} />
      </div>
    </section>
  )
}

// Card grid (reader sections/index.tsx Cards, spec 005 slice 88b). Canvas links go nowhere.
const Cards = ({ section, images }: iBlock) => {
  const columns = ['2', '3', '4'].includes(`${section.columns}`) ? `${section.columns}` : '3'
  const items = (Array.isArray(section.items) ? section.items : []) as {
    imageAssetId?: string
    title?: string
    text?: string
    link?: string
  }[]
  return (
    <section {...bp(section, `site-cards columns-${columns}${section.boxed === true ? ' boxed' : ''}`)}>
      {section.heading ? <h2>{`${section.heading}`}</h2> : null}
      {section.intro ? <p className={'site-cards-intro'}>{`${section.intro}`}</p> : null}
      <ul>
        {items.map((item, index) => {
          const imageUrl = urlOf(images, item?.imageAssetId)
          const card = (
            <>
              {imageUrl ? <img src={imageUrl} alt={''} /> : null}
              <div>
                {item?.title ? <h3>{`${item.title}`}</h3> : null}
                {item?.text ? <p>{`${item.text}`}</p> : null}
              </div>
            </>
          )
          return (
            // eslint-disable-next-line react/no-array-index-key
            <li key={index}>
              {item?.link ? (
                <a className={'site-card'} href={'#'}>
                  {card}
                </a>
              ) : (
                <div className={'site-card'}>{card}</div>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

// Pricing plans (reader sections/index.tsx Pricing, spec 005 slice 88c). Canvas links go nowhere.
const Pricing = ({ section }: iBlock) => {
  const plans = (Array.isArray(section.plans) ? section.plans : []) as {
    name?: string
    price?: string
    period?: string
    features?: unknown
    buttonText?: string
    buttonUrl?: string
    highlight?: boolean
  }[]
  return (
    <section {...bp(section, 'site-pricing')}>
      {section.heading ? <h2>{`${section.heading}`}</h2> : null}
      {section.intro ? <p className={'site-cards-intro'}>{`${section.intro}`}</p> : null}
      <ul>
        {plans.map((plan, index) => {
          const features = Array.isArray(plan?.features)
            ? (plan.features as unknown[]).filter((line): line is string => typeof line === 'string' && !!line.trim())
            : []
          return (
            // eslint-disable-next-line react/no-array-index-key
            <li key={index} className={`site-plan${plan?.highlight === true ? ' highlight' : ''}`}>
              {plan?.name ? <h3>{`${plan.name}`}</h3> : null}
              <p className={'site-price'}>
                <strong>{`${plan?.price ?? ''}`}</strong>
                {plan?.period ? <span> {`${plan.period}`}</span> : null}
              </p>
              {features.length > 0 ? (
                <ul>
                  {features.map((line, i) => (
                    // eslint-disable-next-line react/no-array-index-key
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              ) : null}
              {plan?.buttonUrl && plan?.buttonText ? (
                <a className={'site-button'} href={'#'}>
                  {`${plan.buttonText}`}
                </a>
              ) : null}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

// A map on its own (reader sections/index.tsx MapBlock, spec 005 slice 88c).
const MapBlock = ({ section }: iBlock) =>
  /^https:\/\//.test(`${section.mapUrl || ''}`) ? (
    <section
      {...bp(
        section,
        `site-map-block ${['small', 'medium', 'large'].includes(`${section.height}`) ? section.height : 'medium'}${section.fullWidth === true ? ' site-full' : ''}`,
      )}
    >
      <iframe
        className={'site-map'}
        src={`${section.mapUrl}`}
        title={'Map'}
        loading={'lazy'}
        sandbox={'allow-scripts allow-same-origin'}
        referrerPolicy={'no-referrer'}
      />
    </section>
  ) : null

// Message form (reader MessageForm.tsx, specs/006): the same markup, its fields disabled; nothing is sent here.
const FORM_FIELDS = [
  ['firstName', 'First name 名'],
  ['lastName', 'Last name 姓'],
  ['email', 'Email 邮箱'],
  ['message', 'Message 留言'],
] as const
const MessageForm = ({ section }: iBlock) => (
  <section {...bp(section, 'site-form')}>
    {section.heading ? <h2>{`${section.heading}`}</h2> : null}
    {section.intro ? <p className={'site-cards-intro'}>{`${section.intro}`}</p> : null}
    <form onSubmit={(e) => e.preventDefault()}>
      {FORM_FIELDS.map(([name, label]) => (
        <div key={name} className={`site-form-field ${name}`}>
          <label>{label}</label>
          {name === 'message' ? <textarea rows={5} disabled /> : <input type={'text'} disabled />}
        </div>
      ))}
      <button className={'site-button'} type={'button'} disabled>
        {`${section.buttonText || 'Send'}`}
      </button>
    </form>
  </section>
)

// Cleaned again only when its text changes, so typing in another block stays quick (SC-003).
const Text = ({ section }: iBlock) => {
  const html = `${section.html || ''}`
  const clean = useMemo(() => cleanHtml(html), [html])
  return <section {...bp(section, 'site-text')} dangerouslySetInnerHTML={{ __html: clean }} />
}

const Image = ({ section, images }: iBlock) => {
  const url = urlOf(images, section.assetId)
  return url ? (
    // The Reader sets its margin as a child of .site-page; here the block's frame has it.
    <figure {...bp(section, 'site-image', { margin: 0 })}>
      <img src={url} alt={`${section.alt || ''}`} />
      {section.caption ? <figcaption>{`${section.caption}`}</figcaption> : null}
    </figure>
  ) : null
}

const Gallery = ({ section, images }: iBlock) => (
  <section {...bp(section, 'site-gallery')}>
    {((section.images as { assetId: string; alt?: string }[]) || [])
      .map((image) => ({ ...image, url: urlOf(images, image.assetId) }))
      .filter((image) => image.url)
      .map((image, index) => (
        <img key={`${image.assetId}-${index}`} src={image.url} alt={image.alt || ''} />
      ))}
  </section>
)

const Contact = ({ section, company }: iBlock) => {
  const phone = company?.contactNumber
  const email = company?.email
  const address = company?.address
  return (
    <section {...bp(section, 'site-contact')}>
      <h2>Contact 联系我们</h2>
      <ul>
        {section.showPhone && phone ? (
          <li>
            <a href={'#'}>{phone}</a>
          </li>
        ) : null}
        {section.showEmail && email ? (
          <li>
            <a href={'#'}>{email}</a>
          </li>
        ) : null}
        {section.showAddress && address ? <li>{address}</li> : null}
      </ul>
      {/^https:\/\//.test(`${section.mapUrl || ''}`) ? (
        <iframe
          className={'site-map'}
          src={`${section.mapUrl}`}
          title={'Map'}
          loading={'lazy'}
          sandbox={'allow-scripts allow-same-origin'}
          referrerPolicy={'no-referrer'}
        />
      ) : null}
    </section>
  )
}

// Buttons on their own (reader sections/index.tsx ButtonsBlock, SMN-96).
const ButtonsBlock = (props: iBlock) => (
  <section {...bp(props.section, 'site-buttons-block')}>
    <Buttons {...props} />
  </section>
)

// A small card (reader sections/index.tsx Tile, SMN-96); a link makes the whole card a link. Canvas links go nowhere.
const Tile = ({ section, images }: iBlock) => {
  const imageUrl = urlOf(images, section.imageAssetId)
  const body = (
    <>
      {imageUrl ? <img className={'site-tile-icon'} src={imageUrl} alt={`${section.imageAlt || ''}`} /> : null}
      <div className={'site-tile-body'}>
        {section.title ? <h3 className={'site-tile-title'}>{`${section.title}`}</h3> : null}
        {section.text ? <p className={'site-tile-text'}>{`${section.text}`}</p> : null}
      </div>
    </>
  )
  return typeof section.link === 'string' && isLink(section.link) ? (
    <a {...bp(section, 'site-tile')} href={'#'}>
      {body}
    </a>
  ) : (
    <section {...bp(section, 'site-tile')}>{body}</section>
  )
}

// An empty block of a set height (reader sections/index.tsx Space, SMN-98). The canvas adds a dashed outline and the
// height, so it can be seen and clicked; the published site shows only the space.
export const SPACE_HEIGHTS: { [size: string]: number } = { small: 24, medium: 48, large: 96 }
export const getSpaceHeight = (section: IWebsiteSection) =>
  section.size === 'custom'
    ? (intIn(section.height, 1, 400) ?? 24)
    : Object.keys(SPACE_HEIGHTS).includes(`${section.size}`)
      ? SPACE_HEIGHTS[`${section.size}`]
      : 24
const SpaceBlock = ({ section }: iBlock) => {
  const height = getSpaceHeight(section)
  const { className, style } = bp(section, 'site-space', { height: `${height}px` })
  return (
    <div className={`${className} canvas-space`} style={style} aria-hidden={'true'}>
      <span className={'canvas-space-label'}>{`${height} px`}</span>
    </div>
  )
}

// A title and a line under it (reader sections/index.tsx Heading, SMN-101): the Reader's classes and size variable.
export const getHeadingSize = (section: IWebsiteSection) => {
  const fontSize = section.size === 'custom' ? intIn(section.fontSize, 12, 96) : undefined
  if (fontSize !== undefined) return { size: 'custom', fontSize }
  return { size: ['small', 'medium', 'large'].includes(`${section.size}`) ? `${section.size}` : 'medium' }
}
const HeadingBlock = ({ section }: iBlock) => {
  const { size, fontSize } = getHeadingSize(section)
  const align = (section.style as { align?: unknown } | undefined)?.align
  const centred = ['left', 'right'].includes(`${align}`) ? '' : ' site-heading-centred'
  const { className, style } = bp(
    section,
    `site-heading site-heading-${size}${centred}`,
    fontSize !== undefined ? ({ '--heading-size': `${fontSize}px` } as React.CSSProperties) : undefined,
  )
  return (
    <section className={className} style={style}>
      {/* Untitled, the canvas shows a faint "Header" so the block can be seen and clicked; the site shows nothing. */}
      {`${section.title ?? ''}`.trim() ? (
        <h2 className={'site-heading-title'}>{`${section.title}`}</h2>
      ) : (
        <h2 className={'site-heading-title'} style={{ opacity: 0.35 }}>
          {translate('website-section-type-heading')}
        </h2>
      )}
      {section.text ? <p className={'site-heading-text'}>{`${section.text}`}</p> : null}
    </section>
  )
}

// A row (reader sections/index.tsx Row, SMN-96): its blocks drawn through the same map, so a row can hold a row.
// Values outside the lists fall back to the defaults, as the Reader's. A block inside is picked by clicking it.
const pick = (value: unknown, allowed: readonly string[], fallback: string) =>
  allowed.includes(`${value}`) ? `${value}` : fallback
const Row = (props: iBlock) => {
  const { section, selectedId, onSelect, problemIds = [], canDrag } = props
  const blocks = Array.isArray(section.blocks) ? (section.blocks as IWebsiteSection[]) : []
  const { width, padding, direction, justify, align, gap } = ROW_OPTIONS
  const hasBackground = /^#[0-9a-fA-F]{6}$/.test(`${section.background}`)
  return (
    <section
      {...bp(
        section,
        `site-flex site-flex-${pick(section.width, width.values, width.fallback)} site-pad-${pick(section.padding, padding.values, padding.fallback)}`,
        hasBackground ? ({ '--flex-bg': `${section.background}` } as React.CSSProperties) : undefined,
      )}
    >
      <div
        // An empty row takes a dropped block (SMN-103).
        data-drop-empty={canDrag && blocks.length === 0 ? '' : undefined}
        data-drop-parent={canDrag ? section.id : undefined}
        className={`site-flex-inner site-dir-${pick(section.direction, direction.values, direction.fallback)} site-justify-${pick(section.justify, justify.values, justify.fallback)} site-align-${pick(section.align, align.values, align.fallback)} site-gap-${pick(section.gap, gap.values, gap.fallback)}${section.wrap === false ? ' site-nowrap' : ''}`}
      >
        {blocks.map((block, index) => {
          const Block = BLOCKS[block.type]
          if (!Block) return null
          const basis =
            BASES.includes(`${block.basis}`) && block.basis !== 'auto'
              ? ` site-basis-${`${block.basis}`.replace('/', '-')}`
              : ''
          // The canvas's own classes and click, on the item the Reader has; none where nothing is selectable.
          const canvasClasses = onSelect
            ? ` canvas-child${block.id === selectedId ? ' is-selected' : ''}${problemIds.includes(block.id) ? ' has-problem' : ''}`
            : ''
          return (
            <div
              key={block.id}
              data-testid={onSelect ? `canvas-item-${block.id}` : undefined}
              className={`site-flex-item${basis}${canvasClasses}`}
              // SMN-103: dragged within its row; the canvas reads where a drop goes from these.
              draggable={canDrag || undefined}
              data-drop-index={canDrag ? index : undefined}
              data-drop-parent={canDrag ? section.id : undefined}
              onDragStart={
                canDrag
                  ? (e) => {
                      // The row's own drag would take over.
                      e.stopPropagation()
                      // A picture or text inside dragged on its own is not a block move (review).
                      if (e.target !== e.currentTarget) return e.preventDefault()
                      e.dataTransfer?.setData('text/plain', block.id)
                      startDrag({ kind: 'move', id: block.id, parentId: section.id })
                    }
                  : undefined
              }
              onDragEnd={canDrag ? () => endDrag() : undefined}
              onClick={
                onSelect
                  ? (e) => {
                      e.stopPropagation()
                      onSelect(block.id)
                    }
                  : undefined
              }
            >
              <Block {...props} section={block} />
            </div>
          )
        })}
      </div>
    </section>
  )
}

// What an articles block lists besides its own company's latest (SMN-112), for the canvas.
const getArticleFilters = (section: iBlock['section']) => {
  const tags = Array.isArray(section.tagNames) ? section.tagNames : section.tagName ? [section.tagName] : []
  return [
    ...(section.companyId ? [translate('website-canvas-articles-other-company')] : []),
    ...(tags.length > 0 ? [translate('website-canvas-articles-tags', { tags: tags.join(', ') })] : []),
    ...(section.from || section.to
      ? [translate('website-canvas-articles-days', { from: section.from || '…', to: section.to || '…' })]
      : []),
    ...(section.sort === 'oldest' ? [translate('website-canvas-articles-oldest')] : []),
  ]
}

// The Reader lists the latest articles when the page is shown; the canvas says where they go.
const Articles = ({ section }: iBlock) => {
  const filters = getArticleFilters(section)
  return (
    <section
      {...bp(section, `site-articles${['featured', 'list'].includes(`${section.layout}`) ? ` ${section.layout}` : ''}`)}
    >
      <p>{translate('website-canvas-articles', { count: Number(section.count) || 3 })}</p>
      {filters.length > 0 ? (
        <p>{translate('website-canvas-articles-filtered', { filters: filters.join(', ') })}</p>
      ) : null}
    </section>
  )
}

// The Reader's theme variables (reader:src/components/Website/Site.tsx getThemeStyle): only values the API allows.
const COLOR = /^#[0-9a-fA-F]{6}$/
const COLOR_VARS = {
  primaryColor: '--site-primary',
  backgroundColor: '--site-bg',
  headingColor: '--site-heading',
  secondaryColor: '--site-secondary',
  buttonColor: '--site-button',
} as const
// A button's text colour (reader Site.tsx getTextColor): white when its contrast is 3 or more, else dark.
export const getTextColor = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return 1.05 / (luminance + 0.05) >= 3 ? '#ffffff' : '#212529'
}
export const getThemeStyle = (theme: IWebsiteTheme = {}) => {
  const style: { [name: string]: string } = {}
  ;(Object.keys(COLOR_VARS) as (keyof typeof COLOR_VARS)[]).forEach((key) => {
    if (COLOR.test(`${theme[key]}`)) style[COLOR_VARS[key]] = `${theme[key]}`
  })
  if (style['--site-button']) style['--site-button-text'] = getTextColor(style['--site-button'])
  if (style['--site-secondary']) style['--site-secondary-text'] = getTextColor(style['--site-secondary'])
  if ([960, 1140, 1280].includes(Number(theme.contentWidth))) style['--site-width'] = `${theme.contentWidth}px`
  return Object.keys(style).length > 0 ? (style as React.CSSProperties) : undefined
}

// The Reader's footer icons (reader:src/components/Website/Footer.tsx), copied: tests in both pin the names.
export const FOOTER_ICONS: { [icon: string]: string[] } = {
  address: ['M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11Z', 'M14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z'],
  phone: ['M9 2h6a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z', 'M11 18h2'],
  email: ['M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z', 'm3 7 9 6 9-6'],
  wechat: [
    'M9 4C5.1 4 2 6.5 2 9.6c0 1.8 1 3.3 2.6 4.3L4 16l2.6-1.3c.8.2 1.6.3 2.4.3',
    'M15.5 9c3.6 0 6.5 2.3 6.5 5.2 0 1.5-.8 2.9-2.1 3.8l.6 2-2.3-1.1c-.9.3-1.8.4-2.7.4-3.6 0-6.5-2.3-6.5-5.1S11.9 9 15.5 9Z',
  ],
  message: ['M4 5h16v11H9l-5 4V5Z'],
}

const FooterItem = ({ item, images }: { item: IWebsiteFooterItem; images: iImages }) => {
  switch (item.type) {
    case 'text':
      return <p className={'site-footer-text'}>{item.text}</p>
    case 'contact':
      return (
        <p className={'site-footer-contact'}>
          {FOOTER_ICONS[item.icon] ? (
            <svg aria-hidden viewBox={'0 0 24 24'}>
              {FOOTER_ICONS[item.icon].map((d) => (
                <path key={d} d={d} />
              ))}
            </svg>
          ) : null}
          <span>{item.text}</span>
        </p>
      )
    case 'button':
      return item.label ? (
        <p>
          <a className={'site-button'} href={'#'}>
            {item.label}
          </a>
        </p>
      ) : null
    case 'image': {
      const url = urlOf(images, item.assetId)
      if (!url) return null
      const image = <img src={url} alt={item.alt || ''} />
      return <p className={'site-footer-image'}>{item.link ? <a href={'#'}>{image}</a> : image}</p>
    }
    default:
      return null
  }
}

// The layout's footer, as the Reader's Footer draws it; none without one.
export const Footer = ({ layout, images }: { layout?: IWebsiteLayout | null; images: iImages }) => {
  const footer = layout?.footer
  if (!footer) return null
  return (
    <footer className={'site-footer'}>
      <div className={'site-footer-columns'}>
        {(footer.columns || []).map((column, index) => (
          <div key={index} className={'site-footer-column'}>
            {column.heading ? <h2>{column.heading}</h2> : null}
            {(column.items || []).map((item, itemIndex) => (
              <FooterItem key={itemIndex} item={item} images={images} />
            ))}
          </div>
        ))}
      </div>
      {footer.copyright ? <p className={'site-copyright'}>{footer.copyright}</p> : null}
    </footer>
  )
}

export const BLOCKS: { [type: string]: (props: iBlock) => React.ReactElement | null } = {
  hero: Hero,
  split: Split,
  cards: Cards,
  pricing: Pricing,
  map: MapBlock,
  form: MessageForm,
  text: Text,
  image: Image,
  gallery: Gallery,
  contact: Contact,
  articles: Articles,
  row: Row,
  buttons: ButtonsBlock,
  tile: Tile,
  space: SpaceBlock,
  heading: HeadingBlock,
}
