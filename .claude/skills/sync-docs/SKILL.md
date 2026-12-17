---
name: sync-docs
description: Update docs/USER_GUIDE.md, docs/SETUP_GUIDE.md, and/or docs/TESTING_GUIDE.md after a feature, role, setup, or test-suite change.
argument-hint: [what changed]
context: fork
agent: docs-sync
---

Update whichever of `docs/USER_GUIDE.md`, `docs/SETUP_GUIDE.md`, and
`docs/TESTING_GUIDE.md` are affected by: $ARGUMENTS

Read the actual changed code first, match each doc's existing tone and structure,
and keep edits surgical. Report back which doc(s) you updated and a one-line
summary of each change.
