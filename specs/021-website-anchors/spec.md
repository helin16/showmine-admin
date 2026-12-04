# Feature Specification: Links that scroll to a block on the same page (anchors)

**Feature Branch**: `SMN-113-anchors` | **Created**: 2026-12-04 | **Status**: Approved by Lin 2026-12-04
**Jira**: SMN-113 | **Plan**: `workspace/SPEC-025/plan.md` | **Builds on**: `specs/011-website-block-style` (SMN-97, SMN-99
class names), `specs/004-website-visual-editor` (layout header links)

**Input**: Lin in chat 2026-12-04: "但是原来就一个page 啊？" and then "改成单页", with the other three pages hidden.

## Background

ngmedu.com.au is one page. Its menu items about, classes and contact scroll to sections of that page. 巴村教育中心's
website was built as four pages (`/`, `/about`, `/classes`, `/contact`). The home page already holds all the content.

Facts this spec relies on:

- A menu link (`layout.header.links`), a button, a tile and a card link take only `/<page address>`, `http(s):`,
  `mailto:` or `tel:`. The rule is `isLink` in showmine-api `WebsiteHelper.ts` and in showmine-admin
  `SectionEditors.tsx`, and `getHref` in showmine-reader `WebsiteService.ts`.
- A block's style (`section.style`) has `className` for the site's custom CSS (SMN-99), desktop only. The Reader puts
  it on the block's outermost element (`getBlockStyle` / `withStyle` in `components/Website/sections/index.tsx`). A
  block has no `id` attribute today.
- `layout.header.hiddenPageIds` leaves pages out of the menu. Those pages still open at their address and are listed in
  `/sitemap.xml`.

## User Scenarios & Testing

### User Story 1 - Menu link to a block on the home page (P1)

An admin gives the home page's "about" block the anchor `about`, adds a menu link "ABOUT 关于我们" with the address
`#about`, and hides the About page from the menu.

**Independent Test**: on the published site, clicking the menu link scrolls to that block. The address bar shows
`/#about`. Opening `/#about` directly lands on the block.

**Acceptance**:

1. Given a block with anchor `about`, then its outermost element has `id="about"`.
2. Given a link `#about` in the menu, a button, a tile or a card, then the link's `href` is `#about`. On the phone, the
   menu folds away after the click, as for other links.
3. Given an anchor that is not a lowercase name (`a` to `z`, `0` to `9`, `-`, 1 to 40 characters, starting with a
   letter), then saving is refused (400), and the admin shows the problem by the field.
4. Given two blocks on the same page with the same anchor, then saving is refused; a page block and a shared block
   shown on it with the same anchor are refused at publish.

### Edge Cases

- **A link to an anchor no block has**: accepted. The link opens the top of the page, as any browser does.
- **A link on another page**: `#about` means the block on the page being shown. `/<page>#<anchor>` is not in this
  ticket.
- **Old blocks and links**: unchanged.
- **The phone and tablet styles**: no anchor (as for class names). The anchor is the block's, not a device's.
- **Smooth scrolling**: set by the site's custom CSS (`html{scroll-behavior:smooth}`), not by the Reader.

## Requirements

- **FR-001** A block's style takes an optional `anchor`: 1 to 40 characters, `^[a-z][a-z0-9-]*$`, not starting with
  `site-` (the Reader's own ids, such as `site-menu`). Desktop style only.
- **FR-002** Links (the `link` field kind: menu links, footer buttons and images, block buttons, tiles, cards, plans)
  also take `#<anchor>` with the same pattern.
- **FR-003** Anchors are unique within a page. Saving a page refuses a duplicate among its blocks (rows included);
  saving the layout refuses one among its shared blocks. A page's anchor that a shared block shown on that page also
  has is refused at publish, naming the shared block. Each gives 400 with the path of the second block.
- **FR-004** The Reader gives a block with a valid anchor `id="<anchor>"` on its outermost element, and turns a
  `#<anchor>` link into `href="#<anchor>"`.
- **FR-005** The admin: an "Anchor 锚点" field under the block's class names, with a short hint ("for links such as
  #about"); link fields accept `#about`, and their hint says so. Chinese and English labels.

## Impact on the three repositories (constitution, principle IV / II)

- **showmine-api**: the `anchor` style field, `#anchor` in `isLink`, the duplicate check (FR-001 to FR-003), and tests.
- **showmine-admin**: the anchor field and link checks (FR-005), this spec, and tests.
- **showmine-reader**: the block `id` and `#anchor` links (FR-004), and tests.

## Not in this ticket

Links to a block on another page (`/about#team`), highlighting the menu item of the block in view, a sticky header
offset, leaving menu-hidden pages out of the sitemap.

## Success Criteria

- **SC-001** On 巴村教育中心's site, the menu shows HOME, ABOUT 关于我们, CLASSES 课程列表, CONTACT 联系我们, as on
  ngmedu.com.au. The last three scroll the home page to the same sections as on ngmedu.com.au.
- **SC-002** An anchor or link that breaks the rules is refused on save.
- **SC-003** Existing websites (showmine.com.au, 巴村教育中心 before its change) look the same after the release.
