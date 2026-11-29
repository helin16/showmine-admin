import React from 'react'
import { Radio } from 'antd'
import Button from '../Form/Button'
import Space from '../Form/Space'
import translate from '../../i18n/translate'
import { BLOCK_STYLE_RANGES, CLASS_NAME_MAX, IWebsiteSection } from '../../Types/Website/IWebsite'

// The "Style" part at the end of every block's editor (SMN-97), as mgg-ui's ComponentStyleFields: set choices only.
// Every key is optional; Clear / Default / an empty number removes it, and an empty style is removed from the block.

const COLOR = /^#[0-9a-fA-F]{6}$/
const COLORS = [
  ['background', 'website-style-background'],
  ['textColor', 'website-style-text-color'],
] as const
const NUMBERS = [
  ['padding', 'website-style-padding'],
  ['cornerRadius', 'website-style-corner-radius'],
  ['spaceAbove', 'website-style-space-above'],
  ['spaceBelow', 'website-style-space-below'],
  ['maxWidth', 'website-style-max-width'],
] as const

type iStyleFields = {
  section: IWebsiteSection
  onChange: (section: IWebsiteSection) => void
  // Problems by field name; a style number's is under `style.<key>`.
  errors?: { [field: string]: string }
}

const StyleFields = ({ section, onChange, errors = {} }: iStyleFields) => {
  const style = (
    section.style && typeof section.style === 'object' && !Array.isArray(section.style) ? section.style : {}
  ) as { [key: string]: unknown }
  const setKey = (key: string, value?: string | number) => {
    const next = { ...style }
    if (value === undefined || Number.isNaN(value)) delete next[key]
    else next[key] = value
    const block: { style?: unknown } & IWebsiteSection = { ...section, style: next }
    if (Object.keys(next).length === 0) delete block.style
    onChange(block)
  }
  const id = (key: string) => `${section.id}-style-${key}`
  return (
    <div role={'group'} aria-label={translate('website-style')} className={'website-section-field'}>
      <strong>{translate('website-style')}</strong>
      <Space orientation={'vertical'} style={{ width: '100%' }}>
        {COLORS.filter(([key]) => key !== 'background' || section.type !== 'row').map(([key, label]) => (
          <div key={key}>
            <label htmlFor={id(key)}>{translate(label)}</label>{' '}
            <input
              id={id(key)}
              type={'color'}
              // Not black when unset: picking the colour already shown fires no change, so black could not be chosen.
              value={COLOR.test(`${style[key]}`) ? `${style[key]}` : key === 'background' ? '#ffffff' : '#222222'}
              onChange={(e) => setKey(key, e.target.value)}
            />{' '}
            {style[key] !== undefined ? (
              <Button
                type={'link'}
                size={'small'}
                aria-label={translate('website-style-clear-named', { name: translate(label) })}
                onClick={() => setKey(key)}
              >
                {translate('website-style-clear')}
              </Button>
            ) : (
              <small>{translate('website-style-default')}</small>
            )}
          </div>
        ))}
        <div>
          <div id={id('align')}>{translate('website-style-align')}</div>
          <Radio.Group
            name={id('align')}
            aria-labelledby={id('align')}
            value={style.align ?? 'default'}
            onChange={(e) => setKey('align', e.target.value === 'default' ? undefined : e.target.value)}
          >
            {['default', 'left', 'center', 'right'].map((value) => (
              <Radio key={value} value={value}>
                {translate(value === 'default' ? 'website-style-default' : `website-style-align-${value}`)}
              </Radio>
            ))}
          </Radio.Group>
        </div>
        {NUMBERS.map(([key, label]) => {
          const [min, max] = BLOCK_STYLE_RANGES[key]
          const value = typeof style[key] === 'number' ? (style[key] as number) : undefined
          return (
            <div key={key}>
              <label htmlFor={id(key)}>{`${translate(label)} (${min}-${max} px)`}</label>{' '}
              <input
                id={id(key)}
                type={'number'}
                min={min}
                max={max}
                placeholder={translate('website-style-default')}
                value={value ?? ''}
                // Not clamped per keystroke, so 350 can be typed into a 320 to 1200 field.
                onChange={(e) => setKey(key, e.target.value === '' ? undefined : Number(e.target.value))}
                onBlur={() => value !== undefined && setKey(key, Math.min(max, Math.max(min, Math.round(value))))}
                aria-invalid={errors[`style.${key}`] ? true : undefined}
              />
              {errors[`style.${key}`] ? (
                <div role={'alert'} className={'ant-form-item-explain-error'}>
                  {errors[`style.${key}`]}
                </div>
              ) : null}
            </div>
          )
        })}
        {/* SMN-99: names the site's custom CSS can use, as `.promo`. */}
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
          {errors['style.className'] ? (
            <div role={'alert'} className={'ant-form-item-explain-error'}>
              {errors['style.className']}
            </div>
          ) : null}
        </div>
      </Space>
    </div>
  )
}

export default StyleFields
