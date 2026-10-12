# Sprint 2 starting milestone
Proposed milestone: make the existing workflow reproducible and choose one bounded improvement. This checklist is a proposal; owners and scope require team agreement.
## Repository readiness
- [x] Create the GitHub repository with the intended owner and visibility.
- [x] Publish the reviewed starter files on `main`.
- [ ] Add team access using confirmed GitHub usernames.
- [ ] Review available branch settings and configure pull-request review requirements where supported.
## Baseline evidence
- [ ] Identify the sponsor source version and materials permitted in the repository.
- [ ] Import the baseline without application changes in a separate commit.
- [ ] Document verified setup and startup commands.
- [ ] Run one approved RDF/XML example through Load -> Validate -> Report.
- [ ] Record source version, dataset, rule configuration, findings, and report output.
- [ ] Have another teammate reproduce the run.
## One improvement
- [ ] Record a specific problem observed during the baseline run.
- [ ] Select one small improvement with a named owner, reviewer, and observable acceptance criteria.
- [ ] Confirm it fits the remaining sprint capacity before implementation.
Possible candidates, pending baseline review: clearer file-load feedback, one findings filter, or a clearer findings-detail view. These are alternatives, not a commitment to deliver all three.
The project lead authorized an initial modernization: preserve the supplied application in `baseline/` and develop in `src/`. The first change extracts styles, the application script, and findings filtering; see [modernization notes](modernization.md). Team review and broader baseline acceptance remain pending.
