import React, { useState } from 'react'
import { Input } from 'antd'
import Button from '../Form/Button'
import Space from '../Form/Space'
import MediaPicker from './MediaPicker'
import { Thumbnail } from './SectionEditors'
import translate from '../../i18n/translate'
import IAsset from '../../Types/Asset/IAsset'
import { IWebsiteSeo, SEO_DESCRIPTION_MAX, SEO_TITLE_MAX, SITE_NAME_MAX } from '../../Types/Website/IWebsite'

// Search and sharing details (specs/001-website-builder, US6): title, description and sharing image, for the site
// (settings page) or one page (page editor). Empty ones fall back to the site's, then the company's.
type iSeoFields = {
  // Makes the field ids unique on the page.
  idPrefix: string
  seo: IWebsiteSeo
  onChange: (seo: IWebsiteSeo) => void
  // Problems by field: title, description, imageAssetId.
  errors?: { [field: string]: string }
  // Images by id: null for one that is no longer among the website images.
  images: { [assetId: string]: IAsset | null }
  onImagesPicked?: (assets: IAsset[]) => void
  help: string
  // The site's SEO (settings page) also has its name in titles and its icon (SMN-100).
  site?: boolean
}

type iImageKey = 'imageAssetId' | 'faviconAssetId'

const SeoFields = ({ idPrefix, seo, onChange, errors = {}, images, onImagesPicked, help, site }: iSeoFields) => {
  // The image being picked, if any.
  const [picking, setPicking] = useState<iImageKey>()
  const error = (field: string) =>
    errors[field] ? (
      <div id={`${idPrefix}-${field}-error`} role={'alert'} className={'ant-form-item-explain-error'}>
        {errors[field]}
      </div>
    ) : null
  const textProps = (field: 'title' | 'description' | 'siteName', max: number) => ({
    id: `${idPrefix}-${field}`,
    value: seo[field] || '',
    maxLength: max,
    showCount: true,
    status: errors[field] ? ('error' as const) : undefined,
    'aria-invalid': errors[field] ? true : undefined,
    'aria-describedby': errors[field] ? `${idPrefix}-help ${idPrefix}-${field}-error` : `${idPrefix}-help`,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onChange({ ...seo, [field]: e.target.value }),
  })
  const imageField = (key: iImageKey, label: string) => {
    const imageId = seo[key] || ''
    return (
      // A group named by its label, so the buttons keep their own names.
      <div role={'group'} aria-label={translate(label)}>
        <div>{translate(label)}</div>
        <Space wrap>
          {imageId ? <Thumbnail id={imageId} images={images} /> : <span>{translate('website-image-none')}</span>}
          <Button onClick={() => setPicking(key)}>
            {translate(imageId ? 'website-image-change' : 'website-image-choose')}
          </Button>
          {imageId ? (
            // Null, not left out: the API keeps a key that is not sent.
            <Button onClick={() => onChange({ ...seo, [key]: null })}>{translate('website-image-remove')}</Button>
          ) : null}
        </Space>
        {error(key)}
      </div>
    )
  }
  return (
    <Space orientation={'vertical'} style={{ width: '100%' }}>
      <div id={`${idPrefix}-help`}>{help}</div>
      <div>
        <label htmlFor={`${idPrefix}-title`}>{translate('website-seo-title')}</label>
        <Input {...textProps('title', SEO_TITLE_MAX)} />
        {error('title')}
      </div>
      <div>
        <label htmlFor={`${idPrefix}-description`}>{translate('website-seo-description')}</label>
        <Input.TextArea {...textProps('description', SEO_DESCRIPTION_MAX)} autoSize={{ minRows: 2 }} />
        {error('description')}
      </div>
      {imageField('imageAssetId', 'website-seo-image')}
      {site ? (
        <>
          <div>
            <label htmlFor={`${idPrefix}-siteName`}>{translate('website-seo-site-name')}</label>
            <Input {...textProps('siteName', SITE_NAME_MAX)} placeholder={translate('website-seo-site-name-empty')} />
            {error('siteName')}
          </div>
          {imageField('faviconAssetId', 'website-seo-favicon')}
        </>
      ) : null}
      <MediaPicker
        open={!!picking}
        onCancel={() => setPicking(undefined)}
        onPick={(assets) => {
          onImagesPicked?.(assets)
          if (picking) onChange({ ...seo, [picking]: `${assets[0].id}` })
          setPicking(undefined)
        }}
      />
    </Space>
  )
}

export default SeoFields
