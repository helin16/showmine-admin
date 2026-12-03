# Feature Specification: Articles block from another company, with tags, dates, sorting and count

**Feature Branch**: `SMN-112-articles-source` | **Created**: 2026-12-04 | **Status**: Draft, waiting for Lin's approval
**Jira**: SMN-112 | **Plan**: `workspace/SPEC-024/plan.md` | **Builds on**: `specs/001-website-builder`, `specs/009-website-pages-match` (SMN-94 layouts)

**Input**: Lin in chat 2026-12-04: "能否弄一个component，可以调用其他公司的文章，也可以filter by tags，还有日期，还有sorting 和 number".

## Background

ngmedu.com.au moved to its own company 巴村教育中心 (2026-12-04). Its "Latest News" showed the articles of company
NGM (the XJS Chinese Library). The articles block can only list the website's own company, so the block is empty.

Facts this spec relies on:

- The articles block today has `count` (3 to 12, required), `tagName` (one tag, up to 50 characters) and `layout`
  (grid, featured, list). Rules in showmine-api `WebsiteHelper.ts` (`SECTION_TYPES.articles`).
- The Reader loads each articles block when it shows the page (`loadArticles` in `pages/s/[slug]/[[...page]].tsx`). It
  uses the public article list (`GET /item`, app token, company header). The filters are active and published before now.
  The list is sorted by `publishedAt:DESC`, and `tagNames` is passed when the block has a tag.
- That public list already serves any company's published articles: the Reader's own pages show them to anyone.
- `tagNames` takes a comma-separated list (any of them). When none of the names exists in the company, the list is
  **not filtered** today: every article is returned.

## User Scenarios & Testing

### User Story 1 - Show another company's articles (P1)

An admin of 巴村教育中心 who is also a member of NGM sets the "Latest News" block to list NGM's articles.

**Independent Test**: a block with source company NGM, on 巴村教育中心's website, shows NGM's latest articles.

**Acceptance**:

1. Given the editor is an active member of company B, then the articles block editor offers B as the source. The
   offered companies are the ones the editor belongs to (all companies for ShowMine staff). The website's own company
   is the default.
2. Given a block saved with source B, then the published website lists B's published articles. Each article links to
   its article page, as today.
3. Given the editor is not a member of B, then saving a block with source B is refused (400, "not a company you
   belong to"). Changing someone else's saved source in a request is refused the same way.
4. Given B is later deleted or switched off, then the block shows nothing; the page still loads.

### User Story 2 - Filter by tags and dates (P1)

**Acceptance**:

1. Given tags "news" and "活动", then the block lists articles with either tag.
2. Given a date range (from and/or to, whole days, Melbourne time), then only articles published in it are listed.
   An open end has no limit. Articles published in the future are never listed (as today).
3. Given tags that do not exist in the source company, then the block lists nothing (today it would list everything).

### User Story 3 - Sorting and count (P1)

**Acceptance**:

1. Sort: newest first (default, as today) or oldest first.
2. Count: 1 to 24 (today 3 to 12). Blocks saved before keep their count.

### Edge Cases

- **Old blocks** (no source, one `tagName`): unchanged; they read as source = own company, tags = [tagName], newest
  first.
- **The editor leaves company B** after saving: the block keeps working. Membership is checked when saving, not when
  showing, as with images. Later saves keep the block, as the website already uses that source.
- **The admin canvas** shows where the block goes and a short summary ("6 articles from NGM, tag news"), not the
  articles themselves, as today.
- **From after to**: refused on save.

## Requirements

- **FR-001** The articles block takes these optional fields:
  - `companyId`: the source company's id.
  - `tagNames`: up to 5 tags, 50 characters each. It replaces `tagName`, which is still read for old blocks.
  - `from` and `to`: dates written `YYYY-MM-DD`.
  - `sort`: `newest` or `oldest`.
- **FR-002** `count`: 1 to 24.
- **FR-003** On saving a page, the API accepts a `companyId` that is the website's own company, or a company where the
  saving user is an active, approved member, or any active company when the user is ShowMine staff. Any other id
  gives 400. A source the website already uses (on any of its pages or in its shared blocks) is accepted without the
  check: another editor of the same website chose it.
- **FR-004** The Reader lists the source company's active articles published before now and in the date range, with
  any of the tags, in the chosen order, up to the count. A failure leaves the block empty (as today).
- **FR-005** When the given tags all do not exist, the list is empty. This is fixed in the API's tag filter for every
  caller. Today only the website articles block passes `tagNames` (Reader and admin checked 2026-12-04); other
  clients of the API, if any, would also get an empty list for a missing tag.
- **FR-006** The admin editor: a company picker (the editor's companies, own first), a tag input (up to 5), two date
  pickers, a sort choice, and a count of 1 to 24. Chinese and English labels.

## Impact on the three repositories (constitution, principle IV / II)

- **showmine-api**: the articles block rules (FR-001 to FR-003), the save check, the tag-filter fix (FR-005), and
  tests.
- **showmine-admin**: the editor fields and canvas summary (FR-006), this spec, and tests.
- **showmine-reader**: `loadArticles` uses the block's source, tags, dates and sort (FR-004), and tests.

## Not in this ticket

Paging ("more articles") in the block, filtering by author or channel, sorting by title or views, and showing the
articles on the admin canvas.

## Success Criteria

- **SC-001** On 巴村教育中心's website, "Latest News" set to NGM lists the same 4 latest articles as ngmedu.com.au does
  today.
- **SC-002** Saving a block with a company the editor does not belong to is refused.
- **SC-003** Existing websites (showmine.com.au, 巴村教育中心) look the same after the release until their blocks are
  edited.
