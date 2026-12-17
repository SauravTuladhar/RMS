---
name: add-page
description: Scaffold a new dashboard page or service function following this repo's 3-layer convention (pages by role, data access by domain, UI by type), wired into routes and nav.
argument-hint: [role] [what the page/feature does]
context: fork
agent: feature-page-author
---

Scaffold: $ARGUMENTS

Follow the repo's structure convention you already know — correct feature folder
by role, service function if new data access is needed, route + nav wiring.
Report back which files you created/changed and confirm `npx tsc -b` passes.
