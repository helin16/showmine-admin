# Feature Specification: Style on every website block, and the Space block

**Feature Branch**: `SMN-97-style-space` | **Created**: 2026-11-28 | **Status**: Approved (Lin, in chat 2026-11-28)
**Jira**: SMN-97 (style), SMN-98 (Space) | **Builds on**: specs/010 (rows, blocks inside rows), specs/004 (canvas)
**Plan**: `workspace/SPEC-012/plan-style-space.md` | **Contract**: `workspace/SPEC-012/contract.md`
(the source of truth for fields and for the Reader markup the canvas copies)

## User Story 1: style on every block (P1, SMN-97)

An admin can style any block, as mgg-ui's component style: a background colour, a text colour, text alignment,
padding, corner radius, space above and below, and a maximum width. Every setting is optional; Default or Clear puts the
block back as it was. It works on page blocks, shared blocks, blocks inside a row, rows and Space. A row keeps its own
background (no background in its Style).

**Acceptance**: 1. Every editor ends with a "Style" part. 2. Colours have a picker and Clear; align has Default, left,
centre, right; numbers are clamped to their range on blur and empty means unset. 3. A cleared key is removed, and an
empty style object is removed from the block. 4. The canvas gives each block's outermost element the Reader's class and
inline style, inside rows too.

## User Story 2: Space block (P1, SMN-98)

A blank space: small (default), medium, large or custom (1 to 400 px). The palette has Space; it goes on a page, in
shared blocks and in a row. The canvas draws the Reader's empty div with a dashed outline and its height ("24 px").

## Requirements

- FR-001 Types: `BLOCK_STYLE_RANGES`, `SPACE_CUSTOM_RANGE` (contract values).
- FR-002 `StyleFields.tsx`, rendered by the shared editor wrapper (so every block, nested or not, has it); Space editor
  and its check (custom needs a height) in `SectionEditors.tsx`.
- FR-003 Canvas: `getBlockStyle` (re-checks each value, as the Reader) applied by every block in `canvasBlocks.tsx`;
  Space block; the top-level frame's margin gives way to `spaceAbove` / `spaceBelow`.
- FR-004 en and cn strings. No migration; absent fields keep today's look.

## Out of scope

Free CSS, fonts, borders, hover and per-device styles.
