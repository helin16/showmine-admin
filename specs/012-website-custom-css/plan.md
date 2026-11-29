# Implementation Plan: Custom CSS and class names, site name and icon (spec 012)

**Spec**: `spec.md` | **Contract**: `workspace/SPEC-013/contract.md` | **Approved**: Lin, 2026-11-30

- No migration: `theme` and `seo` are JSON in the API. Changes in API (checks, publish adds `faviconUrl`), Reader
  (class names, `<style>` in the site, title, icon, logo alt) and admin (this repo).
- Admin: the canvas is in the admin document, so the CSS is nested in `.site-canvas` (CSS nesting). A stray `}` in the
  CSS can still end the nesting; it would style only the admin of the user who wrote it (ponytail note in code).
- Constitution: tests for every change (component and page tests); en and cn strings; no new dependency.
- Checks: tests, lint, types, mutation checks, one independent review, Reader browser check at 390 and 1440 px.
