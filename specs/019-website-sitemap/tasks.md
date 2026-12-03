# Tasks: A website's sitemap.xml and robots.txt (SMN-111)

- [x] T001 Spec Kit: spec.md, tasks.md (admin); plan `workspace/SPEC-023/plan.md`
- [ ] T002 Reader: route `src/pages/api/website-file.ts` (FR-001 to FR-006) and two rewrites in `next.config.js`
- [ ] T003 Reader: unit tests for the route (sitemap, robots, siteUrl, pair redirect, unknown host, API failure,
      header missing, XML escaping)
- [ ] T004 Built-app check with a stand-in API (as `SPEC-019/reader-trial.sh`): rewrites on a website host, none on the
      Reader's own host; mutation check of the route; one independent review
- [ ] T005 Merge to Reader master with Lin's approval (deploys production); check SC-001 to SC-003
