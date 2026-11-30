# Feature Specification: Drag and drop blocks in the editor

**Feature Branch**: `SMN-103-drag` | **Created**: 2026-11-30 | **Status**: Approved (Lin, in chat 2026-11-30)
**Jira**: SMN-103 | **Plan**: `workspace/SPEC-016/plan-drag.md` | **Contract**: `workspace/SPEC-016/contract.md`

## User Story 1 (P1)
An admin drags a block from the palette to a place on the canvas (between blocks, into a row, onto an empty page) and
drags blocks already there to another place in their list. A line shows where it goes; places that would break a
limit take nothing. Click to add and the move buttons still work.

## Out of scope
Moving a block across levels (into or out of a row); touch dragging.
