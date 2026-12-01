# Feature Specification: Websites on their ShowMine subdomain and own domain

**Feature Branch**: `SMN-79-domains` | **Created**: 2026-12-01 | **Revised**: 2026-12-01 for the Reader's own server
(SMN-107) | **Status**: Approved by Lin 2026-12-02; subdomain base
`showmine66.com`
**Jira**: SMN-79 | **Plan**: `workspace/SPEC-019/plan.md`

## Background

A website has a ShowMine subdomain made from its name and a 6-character code (SMN-81, for example
`showmine-pty-ltd-2uh82v`). It may also have a domain of its own, which the owner types in the website settings. Today
both are only recorded:

- The website opens only at the Reader path `https://r.showmine66.com/s/<address>`.
- ShowMine staff set the own domain's state (pending, verified, failed) by hand.
- A subdomain never becomes live.

Facts this spec relies on (checked 2026-12-01):

- **The Reader's server.** Since SMN-107 the Reader runs on its own Vultr server (139.84.200.204, Melbourne). Caddy
  sits in front of PM2 and gets each name's HTTPS certificate from Let's Encrypt itself. Caddy's "on-demand TLS" gets
  a certificate the first time a name is visited, but only after asking a URL of ours whether that name is allowed.
- **DNS.** `showmine66.com` is on Alibaba Cloud DNS; `r.showmine66.com` is an A record to the server.
  `showmine.com.au` is on Cloudflare.
- **The subdomain base.** The API's `WEBSITE_SUBDOMAIN_BASE` names the domain the subdomains sit under; when it is not
  set, no subdomain address is shown.
- **Subdomains never clash with existing records.** Every subdomain ends in `-<6-character code>`, so none can match an
  existing record such as `api`, `www` or `cdn`.
- **Base path.** The Reader already builds every website link from the website's base path (`website.basePath`,
  `/s/<address>` by default). Articles open at the Reader's `/item/<id>`.
- **Scheduled jobs.** The API worker already runs them (`node-cron`, `CronJobsQueue`).

## User Scenarios & Testing

### User Story 1 - A website opens on its ShowMine subdomain (P1)

An owner publishes their website. It opens at `https://<subdomain>.<base>` with the same pages, navigation, SEO and
forms as at `/s/<address>`. The settings show the subdomain as live, with its link.

**Acceptance**:

1. Given a published, active website, then `https://<subdomain>.<base>` shows its home page and `/<page>` shows each
   page, over a valid certificate. The first visit may take a few seconds while the certificate is issued.
2. Given the same website, when a visitor follows any link on it, then the link stays on the subdomain (no `/s/`).
   Article links open the article on the same host.
3. Given an unpublished, switched-off or unknown subdomain, then the host shows the same not-found page as an unknown
   address. A draft is never shown, and no certificate is requested for it.
4. Given the settings page, then the subdomain reads "live", with a link, once it has answered over HTTPS, and
   "pending" before.

### User Story 2 - An owner connects their own domain without staff (P1)

An owner types their domain, and the settings tell them exactly which DNS record to add. Once they add it, the state
becomes "verified" on its own and the website opens on the domain over HTTPS.

**Acceptance**:

1. Given an owner saves a domain, then the settings show the record to add, and the state is "pending":
   - for a name below a domain, such as `www.example.com`, a CNAME to `r.showmine66.com`;
   - for a bare domain, such as `example.com`, an A record to the server's address, and the note "remove any other A
     or AAAA record for this name".
2. Given the record is right, then within about 5 minutes the state becomes "verified" without staff action, and the
   website opens on the domain over a valid certificate.
3. Given the record is missing or wrong after a check, then the state stays "pending" with what is wrong, for example
   "example.com points to 1.2.3.4, not to ShowMine". After 7 days pending the state becomes "failed". The owner can ask
   for a new check at any time ("Check now", at most once a minute).
4. Given a bare domain, then its `www.` name is accepted too and sends visitors to the bare domain. A `www.` domain
   accepts its bare name and sends visitors to `www.` in the same way. The settings list the record for both names;
   the second one is optional.
5. Given the owner changes or removes the domain, then the old domain stops serving the website at once, and no new
   certificate is issued for it. A new domain starts again at "pending".
6. Given ShowMine staff, then they can still set the state by hand, as today. The automatic check does not undo a staff
   "failed" until the owner saves the domain again.

### User Story 3 - Search engines see one address (P2)

**Acceptance**: a page's canonical address is on the verified own domain if there is one, else on the live subdomain,
else on `/s/<address>`, wherever the page is opened.

### Edge Cases

- **Domain already in use.** A domain another ShowMine website already uses is refused on save (unchanged).
- **ShowMine's own domains.** ShowMine's own domains and their subdomains cannot be typed as an own domain (unchanged).
- **Cloudflare proxy.** An owner's domain behind Cloudflare's proxy (orange cloud) resolves to Cloudflare, not to the
  server. The reason says to switch it to "DNS only".
- **Renamed website.** A new subdomain comes with the new name. The old subdomain stops working (SMN-81) and gets no
  new certificate.
- **Too many new certificates.** Let's Encrypt issues at most 50 new certificates a week per registered domain, so at
  most 50 new websites a week can go live on the subdomain base. Renewals do not count. Beyond that, the plan's
  wildcard option applies.
- **Bots and scanners.** Visitors that try made-up names under the base, or any name pointed at the server, get no
  certificate: the allow URL says no, and no request reaches Let's Encrypt.
- **Developers and CI.** On a server without `WEBSITE_SUBDOMAIN_BASE`, nothing changes from today.

## Requirements

- **FR-001 Serving.** The Reader serves a website on any host other than its own (`r.showmine66.com`,
  `r2.showmine.com.au`, localhost), at the root path (`/`, `/<page>`), with an empty base path. Only an active,
  published website is shown:
  - `<subdomain>.<base>` shows the website with that subdomain;
  - any other host shows the website whose own domain (or its `www.`/bare pair) it is, if that domain is pending or
    verified.

  `/item/<id>`, `/_next/*`, `/api/*`, `/website.css` and the fonts pass through unchanged.

- **FR-002 Host lookup.** The API answers the host lookup for the Reader only (server key), with the website's address
  and whether the host is the preferred name or its `www.`/bare pair, or with not-found. It never says why a host is
  not found.
- **FR-003 Certificate allow list.** The Reader's allow URL, which Caddy asks before getting a certificate, says yes
  only for a host that FR-001 would show. Answers are cached for 60 seconds.
- **FR-004 Automatic check.** A scheduled job (every 5 minutes) checks every pending own domain and subdomain:
  - an own domain needs its DNS to lead to the server's address only; then an HTTPS request to the name must succeed
    with a valid certificate;
  - on success it sets "verified" (own domain) or "live" (subdomain);
  - otherwise the state stays "pending" with the reason;
  - after 7 days pending it sets "failed" (own domain only).

  "Check now" runs the same check for one website.

- **FR-005 Settings.** The settings show:
  - for the own domain: the exact records to add (User Story 2, items 1 and 4), the reason it is not verified yet, and "Check
    now";
  - the subdomain's live link.
- **FR-006 Staff override.** Staff can still set the own domain state by hand, as today.
- **FR-007 Off switch.** Without `WEBSITE_SUBDOMAIN_BASE` or the server address (`READER_SERVER_IP`), the job does
  nothing and the settings say domains are set up by ShowMine staff.
- **FR-008 Canonical addresses.** As in User Story 3.
- **FR-009 Language and keyboard.** English and Chinese text for every new message; keyboard-usable controls.

## Access, scope, deployment

- **Roles:** the website's company admins (save domain, "Check now"); ShowMine staff (state override, as today);
  visitors (read-only).
- **Company scope:** one website per company, unchanged.
- **Deployment:** API (migration) first, then Reader, then admin. Lin adds a DNS wildcard and two API settings.

## Impact by repository (constitution)

- **showmine-api:**
  - the host lookup route (server key);
  - the domain check (DNS lookup, then HTTPS) and the 5-minute job;
  - "Check now";
  - the reason and timestamps on the website (one migration);
  - the records in the settings response.

  New settings on the production API: `READER_SERVER_IP`, and `WEBSITE_SUBDOMAIN_BASE` if it is not set yet.

- **showmine-reader:**
  - a rewrite rule (next.config.js): on a request Caddy marks as a website host (header `X-ShowMine-Site: 1`, set
    only by Caddy's catch-all site and removed by its named sites), the home page and each page go to the website
    page, which finds the website by the host, with an empty base path, and sends the other name of a `www.`/bare
    pair to the preferred one;
  - the allow URL for Caddy (same server only; Caddy answers 404 for it from outside);
  - canonical addresses (the API gives the site address);
  - the Caddyfile in `deploy/server-setup.sh` (on-demand TLS for every other name).
- **showmine-admin:** the website settings' Addresses section (records, reason, "Check now", live link), in English
  and Chinese.

## Out of scope

- Pointing `showmine.com.au` at the new site. That switches ShowMine's live website, and it is Lin's own decision and
  DNS change, after this feature works.
- Email or other DNS records for owners' domains; buying domains.
- Showing articles in the website's own layout (they keep the Reader's article page).
