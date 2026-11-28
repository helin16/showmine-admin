# Plan: Style on every block, and the Space block (SMN-97, SMN-98, admin)

Plan: `workspace/SPEC-012/plan-style-space.md`. Contract: `workspace/SPEC-012/contract.md`.
Constitution: tests for every piece, Prettier only on changed files, no E2E.

## Approach

- **Types**: `BLOCK_STYLE_RANGES`, `SPACE_CUSTOM_RANGE` in `Types/Website/IWebsite.ts`.
- **Editor**: `Components/Website/StyleFields.tsx` (colour pickers with Clear, align radios with Default, numbers clamped
  on blur), rendered once in `SectionEditor`, so page, shared, nested and row editors all end with it; the row hides
  Background. Space case in `TypeEditor`; `checkSection` requires a height for a custom size.
- **Canvas**: `getBlockStyle` in `canvasBlocks.tsx` returns the Reader's class (`site-has-color`) and inline style; the
  `bp` helper merges it with a block's own class and style on the outermost element. `SpaceBlock` draws the Reader's
  div plus `canvas-space` (dashed outline and label, CSS in `SiteCanvas.tsx`). The top-level frame drops its 24px margin
  on a side the block sets.
- **Palette**: `space` in `ADDABLE_SECTION_TYPES`, icon in `BlockPalette`.

## Checks

Prettier on changed files, ESLint, `tsc`, the whole vitest suite; one independent review; Reader check beside the
Reader build. Merges with Lin's OK, API first.
