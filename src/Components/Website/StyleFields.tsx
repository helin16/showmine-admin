import React, { useEffect, useState } from 'react'
import { Checkbox, Radio } from 'antd'
import Button from '../Form/Button'
import Space from '../Form/Space'
import translate from '../../i18n/translate'
import {
  ANCHOR_MAX,
  BLOCK_STYLE_RANGES,
  CLASS_NAME_MAX,
  DEVICE_STYLE_RANGES,
  IWebsiteSection,
  STYLE_DEVICES,
} from '../../Types/Website/IWebsite'
import { setCanvasDevice, useCanvasDevice } from './Canvas/canvasDevice'

// The "Style" part at the end of every block's editor (SMN-97), as mgg-ui's ComponentStyleFields: set choices only.
// Every key is optional; Clear / Default / an empty number removes it, and an empty style is removed from the block.
// SMN-102: closed until opened (open by itself when a value has a problem), with Desktop, Tablet and Mobile tabs. The
// desktop values are the style's own keys and apply everywhere; a tablet or mobile value overrides them there
// (`style.tablet`, `style.mobile`), and an emptied device is removed.

type iDevice = 'desktop' | (typeof STYLE_DEVICES)[number]
type iStyle = { [key: string]: unknown }

const COLOR = /^#[0-9a-fA-F]{6}$/
const COLORS = [
  ['background', 'website-style-background'],
  ['textColor', 'website-style-text-color'],
] as const
const NUMBERS = [
  ['padding', 'website-style-padding', 'px'],
  ['cornerRadius', 'website-style-corner-radius', 'px'],
  ['spaceAbove', 'website-style-space-above', 'px'],
  ['spaceBelow', 'website-style-space-below', 'px'],
  ['maxWidth', 'website-style-max-width', 'px'],
  ['width', 'website-style-width', '%'],
  ['minWidth', 'website-style-min-width', 'px'],
  ['minHeight', 'website-style-min-height', 'px'],
  ['maxHeight', 'website-style-max-height', 'px'],
] as const

type iStyleFields = {
  section: IWebsiteSection
  onChange: (section: IWebsiteSection) => void
  // Problems by field name; a style value's is under `style.<key>`, a device's under `style.<device>.<key>`.
  errors?: { [field: string]: string }
}

const isObject = (value: unknown): value is iStyle => !!value && typeof value === 'object' && !Array.isArray(value)

const StyleFields = ({ section, onChange, errors = {} }: iStyleFields) => {
  // The tab follows the canvas width buttons, and moves them (SMN-102).
  const device: iDevice = useCanvasDevice()
  const setDevice = setCanvasDevice
  const style: iStyle = isObject(section.style) ? section.style : {}
  const isDevice = device !== 'desktop'
  const values: iStyle = isDevice ? (isObject(style[device]) ? (style[device] as iStyle) : {}) : style
  const setKey = (key: string, value?: string | number | boolean) => {
    const changed = { ...values }
    if (value === undefined || (typeof value === 'number' && Number.isNaN(value))) delete changed[key]
    else changed[key] = value
    const next: iStyle = isDevice ? { ...style, [device]: changed } : changed
    if (isDevice && Object.keys(changed).length === 0) delete next[device]
    const block: { style?: unknown } & IWebsiteSection = { ...section, style: next }
    if (Object.keys(next).length === 0) delete block.style
    onChange(block)
  }
  // Desktop ids stay as before SMN-102, so a label still names its field.
  const id = (key: string) => (isDevice ? `${section.id}-style-${device}-${key}` : `${section.id}-style-${key}`)
  const errorKey = (key: string) => (isDevice ? `style.${device}.${key}` : `style.${key}`)
  const problem = (key: string) =>
    errors[errorKey(key)] ? (
      <div role={'alert'} className={'ant-form-item-explain-error'}>
        {errors[errorKey(key)]}
      </div>
    ) : null
  const unset = translate(isDevice ? 'website-style-inherit' : 'website-style-default')
  const problems = Object.keys(errors).filter((key) => key.startsWith('style.'))
  const hasProblem = problems.length > 0
  // Open while it has a problem, and on the device that has it when the shown one has none (review); otherwise opened
  // and closed by the user, and not closed again when a save clears the problems.
  const [isOpen, setIsOpen] = useState(hasProblem)
  useEffect(() => {
    if (!hasProblem) return
    setIsOpen(true)
    const prefix = device === 'desktop' ? /^style\.[^.]+$/ : new RegExp(`^style\\.${device}\\.`)
    if (!problems.some((key) => prefix.test(key))) {
      const other = STYLE_DEVICES.find((d) => problems.some((key) => key.startsWith(`style.${d}.`)))
      setDevice(other ?? 'desktop')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [problems.join()])
  const numbers: readonly (readonly [string, string, string])[] = [
    ...NUMBERS,
    // A Header's title size per device (its own size field is the desktop one).
    ...(isDevice && section.type === 'heading' ? [['fontSize', 'website-style-font-size', 'px'] as const] : []),
  ]
  return (
    <details
      className={'website-section-field website-section-part'}
      open={isOpen}
      onToggle={(e) => setIsOpen((e.currentTarget as HTMLDetailsElement).open)}
    >
      <summary>
        <strong>{translate('website-style')}</strong>
      </summary>
      <div role={'group'} aria-label={translate('website-style')}>
        <Space orientation={'vertical'} style={{ width: '100%' }}>
          <Radio.Group
            optionType={'button'}
            size={'small'}
            aria-label={translate('website-style-device')}
            value={device}
            onChange={(e) => setDevice(e.target.value)}
          >
            {(['desktop', ...STYLE_DEVICES] as iDevice[]).map((value) => (
              <Radio key={value} value={value}>
                {translate(`website-style-device-${value}`)}
                {/* A device with values of its own is marked. */}
                {value !== 'desktop' && isObject(style[value]) && Object.keys(style[value] as iStyle).length > 0
                  ? ' •'
                  : ''}
              </Radio>
            ))}
          </Radio.Group>
          {isDevice ? <small>{translate('website-style-device-help')}</small> : null}
          {COLORS.filter(([key]) => key !== 'background' || section.type !== 'row').map(([key, label]) => (
            <div key={key}>
              <label htmlFor={id(key)}>{translate(label)}</label>{' '}
              <input
                id={id(key)}
                type={'color'}
                // Not black when unset: picking the colour already shown fires no change, so black could not be chosen.
                value={COLOR.test(`${values[key]}`) ? `${values[key]}` : key === 'background' ? '#ffffff' : '#222222'}
                onChange={(e) => setKey(key, e.target.value)}
              />{' '}
              {values[key] !== undefined ? (
                <Button
                  type={'link'}
                  size={'small'}
                  aria-label={translate('website-style-clear-named', { name: translate(label) })}
                  onClick={() => setKey(key)}
                >
                  {translate('website-style-clear')}
                </Button>
              ) : (
                <small>{unset}</small>
              )}
            </div>
          ))}
          <div>
            <div id={id('align')}>{translate('website-style-align')}</div>
            <Radio.Group
              name={id('align')}
              aria-labelledby={id('align')}
              value={values.align ?? 'default'}
              onChange={(e) => setKey('align', e.target.value === 'default' ? undefined : e.target.value)}
            >
              {['default', 'left', 'center', 'right'].map((value) => (
                <Radio key={value} value={value}>
                  {value === 'default' ? unset : translate(`website-style-align-${value}`)}
                </Radio>
              ))}
            </Radio.Group>
          </div>
          {numbers.map(([key, label, unit]) => {
            const ranges: { [key: string]: readonly [number, number] } = isDevice
              ? DEVICE_STYLE_RANGES
              : BLOCK_STYLE_RANGES
            const [min, max] = ranges[key]
            const value = typeof values[key] === 'number' ? (values[key] as number) : undefined
            return (
              <div key={key}>
                <label htmlFor={id(key)}>
                  {`${translate(label)} (${min}-${max} ${unit})`}
                  {isDevice && key === 'maxWidth' ? ` ${translate('website-style-max-width-none')}` : ''}
                </label>{' '}
                <input
                  id={id(key)}
                  type={'number'}
                  min={min}
                  max={max}
                  placeholder={unset}
                  value={value ?? ''}
                  // Not clamped per keystroke, so 350 can be typed into a 320 to 1200 field.
                  onChange={(e) => setKey(key, e.target.value === '' ? undefined : Number(e.target.value))}
                  onBlur={() => value !== undefined && setKey(key, Math.min(max, Math.max(min, Math.round(value))))}
                  aria-invalid={errors[errorKey(key)] ? true : undefined}
                />
                {problem(key)}
              </div>
            )
          })}
          {isDevice ? (
            <div>
              <div id={id('hidden')}>{translate('website-style-hidden-on')}</div>
              <Radio.Group
                name={id('hidden')}
                aria-labelledby={id('hidden')}
                value={values.hidden === true ? 'hide' : values.hidden === false ? 'show' : 'inherit'}
                onChange={(e) => setKey('hidden', e.target.value === 'inherit' ? undefined : e.target.value === 'hide')}
              >
                {['inherit', 'show', 'hide'].map((value) => (
                  <Radio key={value} value={value}>
                    {translate(value === 'inherit' ? 'website-style-inherit' : `website-style-${value}`)}
                  </Radio>
                ))}
              </Radio.Group>
            </div>
          ) : (
            <Checkbox
              checked={values.hidden === true}
              onChange={(e) => setKey('hidden', e.target.checked || undefined)}
            >
              {translate('website-style-hidden')}
            </Checkbox>
          )}
          {/* SMN-99: names the site's custom CSS can use, as `.promo`; the same on every device. */}
          {isDevice ? null : (
            <div>
              <label htmlFor={id('className')}>{translate('website-style-class')}</label>{' '}
              <input
                id={id('className')}
                type={'text'}
                maxLength={CLASS_NAME_MAX}
                placeholder={'promo dark-band'}
                value={typeof style.className === 'string' ? style.className : ''}
                onChange={(e) => setKey('className', e.target.value === '' ? undefined : e.target.value)}
                onBlur={() =>
                  typeof style.className === 'string' &&
                  setKey('className', style.className.trim().replace(/\s+/g, ' ') || undefined)
                }
                aria-invalid={errors['style.className'] ? true : undefined}
                aria-describedby={id('className-help')}
              />
              <div id={id('className-help')}>
                <small>{translate('website-style-class-help')}</small>
              </div>
              {problem('className')}
            </div>
          )}
          {/* SMN-113: the block's id on the page, so a link such as #about scrolls to it. */}
          {isDevice ? null : (
            <div>
              <label htmlFor={id('anchor')}>{translate('website-style-anchor')}</label>{' '}
              <input
                id={id('anchor')}
                type={'text'}
                maxLength={ANCHOR_MAX}
                placeholder={'about'}
                value={typeof style.anchor === 'string' ? style.anchor : ''}
                onChange={(e) => setKey('anchor', e.target.value === '' ? undefined : e.target.value)}
                onBlur={() => typeof style.anchor === 'string' && setKey('anchor', style.anchor.trim() || undefined)}
                aria-invalid={errors['style.anchor'] ? true : undefined}
                aria-describedby={id('anchor-help')}
              />
              <div id={id('anchor-help')}>
                <small>{translate('website-style-anchor-help')}</small>
              </div>
              {problem('anchor')}
            </div>
          )}
        </Space>
      </div>
    </details>
  )
}

export default StyleFields
