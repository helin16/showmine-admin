# Tasks: Style on every block, and the Space block (SMN-97, SMN-98)

**Tests**: required by the constitution. Paths are admin paths.

- [x] T001 Spec Kit: spec.md, plan.md, tasks.md (this folder)
- [x] T002 Types: `BLOCK_STYLE_RANGES`, `SPACE_CUSTOM_RANGE` in `src/Types/Website/IWebsite.ts`
- [x] T003 `StyleFields.tsx` and its use in every block editor (not Background on a row); en/cn strings; tests
- [x] T004 Space block: palette entry, editor (size radios, custom height), check; tests
- [x] T005 Canvas: `getBlockStyle` on every block's outer element (top level and inside rows), Space drawing; tests
- [ ] T006 Mutation checks, one independent review, browser check with the Reader build (by the caller)
