import React from 'react'
import styled from 'styled-components'
import Icons from '../../Icons'
import translate from '../../../i18n/translate'
import { ADDABLE_SECTION_TYPES } from '../SectionEditors'
import { endDrag, startDrag } from './canvasDrag'

// The blocks to add, as square tiles with an icon and a name, as in the MConnect form designer's Content panel
// (mgg-ui BlockPalette). The side panel (SidePanel) sets --block-tiles (3, 4 or 5 a row) and sizes itself to fit them.
export const BLOCK_TILE_SIZE = '120px'
export const BLOCK_TILE_GAP = '8px'

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(var(--block-tiles, auto-fill), ${BLOCK_TILE_SIZE});
  gap: ${BLOCK_TILE_GAP};
  .block-tile {
    width: ${BLOCK_TILE_SIZE};
    height: ${BLOCK_TILE_SIZE};
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.4rem;
    padding: 0.25rem;
    background: #fff;
    color: #212529;
    border: 1px solid #dee2e6;
    font-size: 0.85rem;
    line-height: 1.1;
    cursor: pointer;
    .anticon {
      font-size: 24px;
    }
    &:hover:not(:disabled) {
      border-color: #1677ff;
      color: #1677ff;
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.12);
    }
    &:disabled {
      cursor: not-allowed;
      opacity: 0.45;
    }
  }
`

const ICONS: { [type: string]: React.ComponentType } = {
  hero: Icons.FileImageOutlined,
  split: Icons.PicLeftOutlined,
  cards: Icons.CreditCardOutlined,
  pricing: Icons.DollarOutlined,
  map: Icons.EnvironmentOutlined,
  form: Icons.MailOutlined,
  text: Icons.FileTextOutlined,
  image: Icons.PictureOutlined,
  gallery: Icons.AppstoreOutlined,
  contact: Icons.ContactsOutlined,
  articles: Icons.ReadOutlined,
  row: Icons.ColumnWidthOutlined,
  buttons: Icons.LinkOutlined,
  tile: Icons.IdcardOutlined,
  space: Icons.ColumnHeightOutlined,
  heading: Icons.FontSizeOutlined,
}

// `types`: the blocks offered; a row inside a row leaves Row out (rows go two deep at most).
// `canDrag`: false in a row's editor, whose tiles add into that row, which a drop on the canvas would not (review).
type iBlockPalette = { isFull: boolean; onAdd: (type: string) => void; types?: string[]; canDrag?: boolean }

// Click a tile to add it, or drag it to a place on the canvas (SMN-103).
const BlockPalette = ({ isFull, onAdd, types = ADDABLE_SECTION_TYPES, canDrag = true }: iBlockPalette) => (
  <Grid role={'group'} aria-label={translate('website-section-add')}>
    {types.map((type) => {
      const Icon = ICONS[type]
      const name = translate(`website-section-type-${type}`)
      return (
        <button
          key={type}
          type={'button'}
          className={'block-tile'}
          aria-label={translate('website-section-add-named', { name })}
          disabled={isFull}
          onClick={() => onAdd(type)}
          draggable={canDrag && !isFull}
          onDragStart={(e) => {
            e.dataTransfer?.setData('text/plain', type)
            if (e.dataTransfer) e.dataTransfer.effectAllowed = 'copy'
            startDrag({ kind: 'new', type })
          }}
          onDragEnd={() => endDrag()}
        >
          <Icon aria-hidden />
          <span>{name}</span>
        </button>
      )
    })}
  </Grid>
)

export default BlockPalette
