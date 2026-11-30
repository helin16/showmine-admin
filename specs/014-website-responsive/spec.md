# Feature Specification: Style per device, whole banner picture, closed editor parts

**Feature Branch**: `SMN-102-responsive` | **Created**: 2026-11-30 | **Status**: Approved (Lin, in chat 2026-11-30)
**Jira**: SMN-102 | **Plan**: `workspace/SPEC-015/plan-responsive.md` | **Contract**: `workspace/SPEC-015/contract.md`

## User Story 1: style per device (P1)
An admin sets a block's style for desktop, and overrides it for tablet and mobile: every style value, plus hide, width
(%), minimum and maximum width and height, and a Header's title size. The canvas shows each device at its width.

## User Story 2: a banner showing its whole picture (P1)
On a wide screen a banner no longer cuts its picture: "Show the whole picture" keeps the banner in the picture's
proportions.

## User Story 3: closed parts (P2)
The Style part and the layout part of every block editor are closed until opened, as mgg-ui's "▶ Style".
