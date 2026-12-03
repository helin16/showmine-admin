# Feature Specification: A website's sitemap.xml and robots.txt

**Feature Branch**: `SMN-111-sitemap` | **Created**: 2026-12-03 | **Status**: Draft, waiting for Lin's approval
**Jira**: SMN-111 | **Plan**: `workspace/SPEC-023/plan.md` | **Builds on**: `specs/018-website-domains` (SMN-79)

**Input**: Lin in chat 2026-12-03, after showmine.com.au moved to the website builder: "加上 sitemap.xml 和 robots.txt".

## Background

Since SMN-79 a published website opens on its ShowMine subdomain and on its own domain. Caddy marks those requests
with `X-ShowMine-Site: 1`, and the Reader rewrites their page addresses to the website page. On such a host,
`/sitemap.xml` and `/robots.txt` return 404 today (checked on https://showmine.com.au, 2026-12-03). Search engines
then find a website's pages only by following its links.

Facts this spec relies on:

- The website copy from `GET /publicWebsite/:slug` lists every published page in order (the first is the home page)
  and carries `siteUrl`: the verified own domain, else the live subdomain, else none (SMN-79 User Story 3).
- The Reader finds a host's website with `WebsiteService.lookupHost` (kept a minute per host), which also says where
  the other name of a www./bare pair sends visitors.
- The copy has no time of publishing, so the sitemap has no `lastmod`.

## User Scenarios & Testing

### User Story 1 - Search engines find every page (P1)

A search engine asks a website's host for `/sitemap.xml` and gets every page of the published website at its preferred
address.

**Independent Test**: on a website host, `/sitemap.xml` returns XML that lists each page once.

**Acceptance**:

1. Given a published website on its own domain or subdomain, then `/sitemap.xml` returns a standard sitemap
   (`application/xml`) with one `<loc>` per page: the home page at the site address, every other page at
   `<site address>/<page>`.
2. Given the website has a verified own domain, then every address in the sitemap is on that domain, also when the
   sitemap is asked for on the subdomain.
3. Given the other name of a www./bare pair, then `/sitemap.xml` sends the visitor to the same file on the preferred
   name, as pages do.
4. Given an unknown, unpublished or switched-off host, then `/sitemap.xml` returns 404, as its pages do. A draft page is
   never listed.

### User Story 2 - Crawlers are told where the sitemap is (P1)

**Independent Test**: on a website host, `/robots.txt` returns plain text that allows crawling and names the sitemap.

**Acceptance**:

1. Given a published website, then `/robots.txt` returns `text/plain` that allows every crawler everywhere and has a
   `Sitemap:` line with the full address of the website's sitemap at its preferred address.
2. Given the other name of a pair, then it sends the visitor to the preferred name's `/robots.txt`.
3. Given an unknown host, then 404 (crawlers read a missing robots.txt as "allow all").

### Edge Cases

- **The API fails or is rate-limited.** 404 for both files, logged by message only (the server key is never logged).
  A 5xx on robots.txt would make search engines stop crawling the whole site for a while; a 404 does not.
- **The Reader's own hosts** (`r.showmine66.com`, `r2.showmine.com.au`): unchanged. Caddy's named sites remove the
  header, so these files keep their current answers there.
- **Page addresses** are a-z, 0-9 and hyphens (SMN-79), so a page can never be called `sitemap.xml` or `robots.txt`.
- **Articles** (`/item/<id>`) are not in the sitemap: out of scope (see below).

## Requirements

- **FR-001** On a website host only (Caddy's `X-ShowMine-Site: 1`), the Reader answers `/sitemap.xml` and
  `/robots.txt`. Anywhere else nothing changes.
- **FR-002** The sitemap lists every page of the published copy once, in the website's order, at the site address:
  `siteUrl` when the copy has one, else `https://<the request's host>`. Characters are XML-escaped.
- **FR-003** robots.txt: `User-agent: *`, `Allow: /`, and `Sitemap: <site address>/sitemap.xml`.
- **FR-004** The other name of a pair: a temporary redirect to the same file on the preferred name (as pages, SMN-79).
- **FR-005** Unknown, unpublished or switched-off host, or an API failure: 404. No page view is counted for either file.
- **FR-006** Both files may be kept by browsers and proxies for an hour (`Cache-Control: public, max-age=3600`).

## Impact on the three repositories (constitution, principle IV / II)

- **showmine-admin**: this spec and its tasks only. No admin screen changes: the files follow the pages and domains
  already set in the website settings.
- **showmine-reader**: two rewrites in `next.config.js` beside the SMN-79 ones, and one API route that writes both
  files; unit tests and a built-app check.
- **showmine-api**: unaffected. The Reader uses the existing `GET /publicWebsite/host/:host` and
  `GET /publicWebsite/:slug`; no contract change.

## Success Criteria

- **SC-001** On https://showmine.com.au after deploy: `/sitemap.xml` lists `/`, `/blog`, `/pricing`, `/contact-us` (the
  website's pages at that time) on `https://showmine.com.au`, and `/robots.txt` names that sitemap.
- **SC-002** `https://www.showmine.com.au/sitemap.xml` redirects to `https://showmine.com.au/sitemap.xml`.
- **SC-003** `https://r.showmine66.com/robots.txt` and `/sitemap.xml` answer as before the change.

## Out of scope

Articles in the sitemap; `lastmod` (the copy has no publish time); an owner's own robots rules or noindex choice;
the Reader's own hosts' robots.txt.
