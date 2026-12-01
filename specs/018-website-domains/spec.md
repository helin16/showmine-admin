# Feature Specification: Websites on their ShowMine subdomain and own domain

**Feature Branch**: `SMN-79-domains` | **Created**: 2026-12-01 | **Status**: Draft, waiting for Lin's approval
**Jira**: SMN-79 | **Plan**: `workspace/SPEC-019/plan.md`

## Background

A website has a ShowMine subdomain made from its name (SMN-81, for example `showmine-pty-ltd-2uh82v`) and may have a
domain of its own that the owner types in the website settings. Both are only recorded today: the website opens only
at the Reader path `https://r.showmine66.com/s/<address>`, ShowMine staff set the own domain's state (pending,
verified, failed) by hand, and a subdomain never becomes live.

Facts this spec relies on (checked 2026-12-01):

- The Reader is a Next.js app on Vercel; `r.showmine66.com` is a CNAME to `cname.vercel-dns.com`.
- `showmine66.com`'s DNS is served by ShowMine's own server (`ecs.showmine66.com`), not by Vercel.
- Vercel adds a domain to a project through its REST API, issues its HTTPS certificate itself once the domain's DNS
  points at Vercel, and reports whether the DNS is right (and, when the domain is in use elsewhere on Vercel, the TXT
  record that proves ownership).
- The Reader already builds every link from the website's base path (`website.basePath`, `/s/<address>` by default).
- The API worker already runs scheduled jobs (`node-cron`, `CronJobsQueue`).

## User Scenarios & Testing

### User Story 1 - A website opens on its ShowMine subdomain (P1)

An owner publishes their website; it opens at `https://<subdomain>.showmine66.com` with the same pages, navigation,
SEO and forms as at `/s/<address>`, and the settings show the subdomain as live with its link.

**Acceptance**:
1. Given a published, active website, when its subdomain is set up on Vercel, then `https://<subdomain>.showmine66.com`
   shows its home page and `/<page>` shows each page, over a valid certificate.
2. Given the same website, when a visitor follows any link on it, then the link stays on the subdomain (no `/s/`).
3. Given an unpublished, switched-off or unknown subdomain, then the host shows the same not-found page as an unknown
   address; a draft is never shown.
4. Given the settings page, then the subdomain's state reads "live" with a link once it is served, and "pending"
   before.

### User Story 2 - An owner connects their own domain without staff (P1)

An owner types their domain; the settings tell them exactly which DNS records to add; once they add them, the state
becomes "verified" on its own and the website opens on the domain over HTTPS.

**Acceptance**:
1. Given an owner saves `www.example.com`, then the settings show the record(s) to add: for a subdomain such as `www`,
   a CNAME to Vercel's target; for a bare domain such as `example.com`, an A record to Vercel's address; plus any TXT
   record Vercel asks for to prove ownership. The state is "pending".
2. Given the records are right, then within about 5 minutes the state becomes "verified" without staff action, and
   the website opens on the domain over a valid certificate.
3. Given the records are missing or wrong after the check, then the state stays "pending" with what is wrong (for
   example "the CNAME points to another address"); after 7 days pending it becomes "failed", and the owner can ask
   for a new check.
4. Given the owner changes or removes the domain, then the old domain stops serving the website and is removed from
   Vercel; a new domain starts again at "pending".
5. Given ShowMine staff, then they can still set the state by hand (as today); the automatic check does not undo a
   staff "failed" until the owner saves the domain again.

### User Story 3 - Search engines see one address (P2)

**Acceptance**: a page's canonical address is on the verified own domain if there is one, else on the live subdomain,
else on `/s/<address>`, wherever the page is opened.

### Edge Cases

- A domain another ShowMine website already uses is refused on save (unchanged).
- A domain already on another Vercel account: Vercel asks for a TXT record; the settings show it.
- ShowMine's own domains (`showmine66.com` and its subdomains) cannot be typed as an own domain (unchanged).
- Vercel unreachable or refusing: the save of the domain still succeeds, the state stays "pending" with
  "not set up yet", and the next scheduled check tries again.
- Recording on a server without the Vercel settings (developers, CI): the feature is off, states are only changed by
  staff, as today.

## Requirements

- **FR-001**: The Reader serves a website on any host other than its own (`r.showmine66.com`, previews, localhost)
  by asking the API which website that host belongs to; only an active, published website whose subdomain is live or
  whose own domain is verified is shown, at the root path (`/`, `/<page>`), with an empty base path.
- **FR-002**: The API answers the host lookup for the Reader only (server key), with the website's address or
  not-found; it never says why a host is not found.
- **FR-003**: Saving, changing or removing an own domain adds it to or removes it from the Reader's Vercel project.
  A new website's subdomain is added when the website is first published.
- **FR-004**: A scheduled job (every 5 minutes) asks Vercel about every pending own domain and subdomain and sets
  "verified" / "live" when Vercel reports the DNS right and the certificate issued, keeps "pending" with the reason
  otherwise, and sets "failed" after 7 days pending.
- **FR-005**: The settings show, for a pending own domain, the exact DNS records to add (from Vercel's answer), the
  reason it is not verified yet, a "Check now" button (at most once a minute), and the subdomain's live link.
- **FR-006**: Staff override of the own domain state stays as today.
- **FR-007**: Without the Vercel settings on the API server, FR-003 and FR-004 do nothing and the settings say domains
  are set up by ShowMine staff.
- **FR-008**: Canonical addresses as in User Story 3.
- **FR-009**: English and Chinese text for every new message; keyboard-usable controls.

## Impact by repository (constitution)

- **showmine-api**: host lookup route (server key); Vercel domain helper (add, remove, check); the 5-minute job; the
  state reasons and timestamps on the website (one migration: `customDomainReason`, `customDomainCheckedAt`,
  `customDomainSince`); settings route returns the DNS records. New environment values on the production server only:
  the Vercel token, team and Reader project ids.
- **showmine-reader**: middleware that maps a host to a website and rewrites to its pages; the base path empty on
  its own host; canonical addresses.
- **showmine-admin**: the website settings' Addresses section (records, reasons, "Check now", live link); English
  and Chinese text.

## Out of scope

- Pointing `showmine.com.au` at the new site: that switches ShowMine's live website and is Lin's own decision and
  DNS change, after this feature works.
- Email or other DNS records for owners' domains; buying domains.
