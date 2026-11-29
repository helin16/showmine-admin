# Feature Specification: Custom CSS and class names, site name and icon

**Feature Branch**: `SMN-99-custom-css` | **Created**: 2026-11-30 | **Status**: Approved (Lin, in chat 2026-11-30)
**Jira**: SMN-99 (CSS, classes), SMN-100 (site name, icon, logo alt) | **Builds on**: specs/011 (block style)
**Plan**: `workspace/SPEC-013/plan-custom-css.md` | **Contract**: `workspace/SPEC-013/contract.md`
(the source of truth for fields, limits and the Reader markup the canvas copies)

## User Story 1: the site's own CSS and class names (P1, SMN-99)

An admin can write CSS for the whole site (Layout > Theme), and give any block class names (its Style part) so the CSS
can style it. Every page of that site loads the CSS after the site's own styles; no other site does.

**Acceptance**: 1. Theme has a "Custom CSS" box (monospace, at most 20000 characters); CSS with `<` is marked at once
and refused by the API. 2. Every block's Style part has "Class names" (at most 100; letters, digits, - and _, single
spaces), tidied on blur, empty removes it. 3. The canvas draws the class names and the CSS, the CSS nested in the
canvas so it cannot style the admin.

## User Story 2: site name in titles, site icon (P2, SMN-100)

On the settings page an admin can set the name shown after "|" in page titles (empty: the company name) and choose the
site's icon from the website images. With the name hidden in the header, the logo carries the company name.

## Requirements

- FR-001 Types: `customCss`, `siteName`, `faviconAssetId`; `CUSTOM_CSS_MAX`, `SITE_NAME_MAX`, `CLASS_NAME_MAX`,
  `CLASS_NAMES`; `toSeo(seo, site)` sends the site keys always.
- FR-002 `LayoutEditors.tsx` ThemeEditor CSS box; `StyleFields.tsx` class names; `checkSection` refuses bad names.
- FR-003 `SeoFields.tsx` with `site`: site name and icon picker; the settings page loads both thumbnails.
- FR-004 Canvas: `getBlockStyle` adds class names; `getCanvasCss` nests the CSS in `.site-canvas`; logo alt.
