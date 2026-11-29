# Feature Specification: Header block

**Feature Branch**: `SMN-101-heading` | **Created**: 2026-11-30 | **Status**: Approved (Lin, in chat 2026-11-30)
**Jira**: SMN-101 | **Plan**: `workspace/SPEC-014/plan-heading.md` | **Contract**: `workspace/SPEC-014/contract.md`

## User Story 1: a sized title with a line under it (P1)

An admin adds a "Header" block: a title and an optional line under it, as "Perfect Integration" on showmine.com.au.
The title is small, medium (default), large or a custom size (12 to 96 px), centred unless the block's style aligns it.

**Acceptance**: 1. The palette has Header. 2. The editor has Title (required), Line, Title size and, for custom, the
size. 3. The canvas draws it as the Reader. 4. It works on pages, in shared blocks and in rows, with the Style part.
